//! Several statements that succeed or fail together. The SQL plugin runs every statement on
//! any connection of its pool, so a transaction cannot be made from the page.

use serde::Deserialize;
use serde_json::Value;
use sqlx::{AssertSqlSafe, SqlitePool};
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

use crate::DB_URL;

#[derive(Deserialize)]
pub struct Statement {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

#[tauri::command]
pub async fn db_transaction(
    instances: State<'_, DbInstances>,
    statements: Vec<Statement>,
) -> Result<(), String> {
    let pool = {
        let instances = instances.0.read().await;
        // SQLite is the only driver that is compiled in.
        let DbPool::Sqlite(pool) = instances.get(DB_URL).ok_or("the database is not open")?;
        pool.clone()
    };
    run(&pool, statements).await.map_err(|e| e.to_string())
}

async fn run(pool: &SqlitePool, statements: Vec<Statement>) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    for Statement { sql, params } in statements {
        // The page can already run any statement through the SQL plugin.
        let mut query = sqlx::query(AssertSqlSafe(sql));
        for value in params {
            // The same conversions as in the plugin.
            query = match value {
                Value::Null => query.bind(None::<String>),
                Value::String(text) => query.bind(text),
                Value::Number(number) => query.bind(number.as_f64()),
                Value::Bool(value) => query.bind(value),
                other => query.bind(other.to_string()),
            };
        }
        query.execute(&mut *tx).await?;
    }
    // Dropping an unfinished transaction rolls it back.
    tx.commit().await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use sqlx::sqlite::SqlitePoolOptions;

    fn statement(sql: &str, params: Vec<Value>) -> Statement {
        Statement {
            sql: sql.into(),
            params,
        }
    }

    #[test]
    fn applies_all_statements_or_none() {
        tauri::async_runtime::block_on(async {
            // One connection: every new one would get its own empty database.
            let pool = SqlitePoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .unwrap();
            let create =
                "CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER, parent TEXT REFERENCES t(id))";
            run(&pool, vec![statement(create, vec![])]).await.unwrap();
            let insert = "INSERT INTO t VALUES ($1, $2, $3)";

            // A child before its parent is fine when the check waits for the end.
            let good = vec![
                statement("PRAGMA defer_foreign_keys = ON", vec![]),
                statement(insert, vec![json!("b"), json!(2), json!("a")]),
                statement(insert, vec![json!("a"), json!(1), Value::Null]),
            ];
            run(&pool, good).await.unwrap();

            let bad = vec![
                statement("DELETE FROM t", vec![]),
                statement(insert, vec![json!("c"), json!(3), json!("nowhere")]),
            ];
            assert!(run(&pool, bad).await.is_err());

            let rows: Vec<(String, i64)> = sqlx::query_as("SELECT id, n FROM t ORDER BY id")
                .fetch_all(&pool)
                .await
                .unwrap();
            assert_eq!(rows, vec![("a".into(), 1), ("b".into(), 2)]);
        });
    }
}
