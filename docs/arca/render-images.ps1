# Renders the upload images for libra_arca_post.html from render.html with headless Edge.
# Usage:  powershell -ExecutionPolicy Bypass -File docs\arca\render-images.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here 'img'
New-Item -ItemType Directory -Force $out | Out-Null
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Edge or Chrome not found' }
$profileDir = Join-Path $env:TEMP 'libra-render-profile'
$src = 'file:///' + ((Join-Path $here 'render.html') -replace '\\', '/' -replace ' ', '%20')

# name, hash, width, height (CSS px; output is 2x)
$shots = @(
  @('01_archive.png', 'archive', 1000, 520),
  @('02_entity.png',  'entity',  760, 900),
  @('03_story.png',   'story',   760, 900),
  @('04_world.png',   'world',   760, 900)
)

foreach ($s in $shots) {
  $file = Join-Path $out $s[0]
  if (Test-Path $file) { Remove-Item $file }
  $argLine = "--headless=new --disable-gpu --hide-scrollbars --no-first-run `"--user-data-dir=$profileDir`" " +
             "--force-device-scale-factor=2 --window-size=$($s[2]),$($s[3]) --virtual-time-budget=10000 " +
             "`"--screenshot=$file`" `"$src#$($s[1])`""
  Start-Process -FilePath $edge -ArgumentList $argLine -Wait -NoNewWindow
  if (-not (Test-Path $file)) { throw "Render failed: $($s[0])" }

  # Trim the empty background below the mock windows (the archive banner keeps its fixed size).
  if ($s[1] -ne 'archive') {
    $bmp = [System.Drawing.Bitmap]::FromFile($file)
    $bg = $bmp.GetPixel(2, $bmp.Height - 2).ToArgb()
    $last = $bmp.Height - 1
    :scan for ($y = $bmp.Height - 1; $y -ge 0; $y--) {
      for ($x = 0; $x -lt $bmp.Width; $x += 3) {
        if ($bmp.GetPixel($x, $y).ToArgb() -ne $bg) { $last = $y; break scan }
      }
    }
    $h = [Math]::Min($bmp.Height, $last + 1 + 52)
    $crop = $bmp.Clone([System.Drawing.Rectangle]::new(0, 0, $bmp.Width, $h), $bmp.PixelFormat)
    $bmp.Dispose()
    $crop.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $crop.Dispose()
  }
  $img = [System.Drawing.Image]::FromFile($file)
  Write-Output ("{0}  {1}x{2}  {3:N0} KB" -f $s[0], $img.Width, $img.Height, ((Get-Item $file).Length / 1KB))
  $img.Dispose()
}
