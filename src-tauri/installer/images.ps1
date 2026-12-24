# Draws sidebar.bmp and header.bmp from images.html. Run it after changing the pictures:
# powershell -ExecutionPolicy Bypass -File src-tauri/installer/images.ps1
Add-Type -AssemblyName System.Drawing
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$temp = Join-Path $env:TEMP 'smart-planner-installer'
New-Item -ItemType Directory -Force $temp | Out-Null
$sheet = Join-Path $temp 'sheet.png'
$page = ([Uri](Join-Path $PSScriptRoot 'images.html')).AbsoluteUri
Start-Process $edge -Wait -ArgumentList '--headless=new', '--disable-gpu', '--no-first-run', "--user-data-dir=`"$temp\profile`"", '--allow-file-access-from-files', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=800,400', '--virtual-time-budget=3000', "--screenshot=`"$sheet`"", $page

# NSIS reads only plain 24-bit bitmaps
$source = New-Object System.Drawing.Bitmap $sheet
foreach ($picture in @(@('sidebar', 0, 164, 314), @('header', 200, 150, 57))) {
  $area = New-Object System.Drawing.Rectangle $picture[1], 0, $picture[2], $picture[3]
  $bitmap = $source.Clone($area, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $bitmap.Save((Join-Path $PSScriptRoot "$($picture[0]).bmp"), [System.Drawing.Imaging.ImageFormat]::Bmp)
  $bitmap.Dispose()
}
$source.Dispose()
