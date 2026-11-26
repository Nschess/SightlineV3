param(
    [Parameter(Mandatory)][string]$RenderDir,
    [string]$ReferenceImage,
    [switch]$CompareApproved
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$frames = (Resolve-Path -LiteralPath $RenderDir).Path
$manifest = Get-Content -LiteralPath (Join-Path $frames 'comparison.json') -Raw | ConvertFrom-Json
if ($manifest.columns.Count -ne 2) {
    throw 'Expected a two-column render.'
}
if ($CompareApproved) {
    if ($manifest.columns[0].sha256 -ne 'd4e8e25d4939d7fb15689df6de23ba25824a40a10372203d81099c26b2758775') {
        throw 'The first column must be the approved Stylized Riptide GLB.'
    }
    $labels = @('Approved Stylized Riptide','Final enhancement candidate')
} else {
    if ($manifest.columns[0].file -ne 'build21-original-reference.glb' -or !$ReferenceImage) {
        throw 'Expected the Build 21 render and the supplied reference image.'
    }
    $reference = (Resolve-Path -LiteralPath $ReferenceImage).Path
    $labels = @('Build 21','Stylized Riptide')
}

function New-Sheet([int]$Width, [int]$Height) {
    $bitmap = [Drawing.Bitmap]::new($Width, $Height, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.Clear([Drawing.Color]::FromArgb(16, 23, 33))
    $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
    return @{ Bitmap = $bitmap; Graphics = $graphics }
}

function Write-Label($Sheet, [string]$Text, [int]$X, [int]$Y, [int]$Size, [switch]$Secondary) {
    $color = if ($Secondary) { [Drawing.Color]::FromArgb(172, 197, 209) } else { [Drawing.Color]::FromArgb(236, 243, 244) }
    $style = if ($Secondary) { [Drawing.FontStyle]::Regular } else { [Drawing.FontStyle]::Bold }
    $font = [Drawing.Font]::new('Segoe UI', $Size, $style, [Drawing.GraphicsUnit]::Pixel)
    $brush = [Drawing.SolidBrush]::new($color)
    try { $Sheet.Graphics.DrawString($Text, $font, $brush, $X, $Y) }
    finally { $font.Dispose(); $brush.Dispose() }
}

# Crop only the margin around the vertical center axis. Both rendered columns
# retain the same vertical field, pose-specific proportions and pixel scale.
function Draw-Frame($Sheet, [string]$Path, [int]$X, [int]$Y, [int]$Width, [int]$Height) {
    $image = [Drawing.Bitmap]::new($Path)
    try {
        $cropWidth = [int][Math]::Round($Width * $image.Height / $Height)
        if ($cropWidth -gt $image.Width) {
            throw "Frame is too narrow for this viewport: $Path"
        }
        $cropX = [int][Math]::Floor(($image.Width - $cropWidth) / 2)
        $source = [Drawing.Rectangle]::new($cropX, 0, $cropWidth, $image.Height)
        $destination = [Drawing.Rectangle]::new($X, $Y, $Width, $Height)
        $Sheet.Graphics.DrawImage($image, $destination, $source, [Drawing.GraphicsUnit]::Pixel)
    }
    finally { $image.Dispose() }
}

function Save-Sheet($Sheet, [string]$Name) {
    try { $Sheet.Bitmap.Save((Join-Path $frames $Name), [Drawing.Imaging.ImageFormat]::Png) }
    finally { $Sheet.Graphics.Dispose(); $Sheet.Bitmap.Dispose() }
}

if ($CompareApproved) {
    $sheet = New-Sheet 1296 981
    for ($column=0; $column -lt 2; $column++) {
        $x = 20 + $column * 638
        Write-Label $sheet $labels[$column] $x 15 32
        Write-Label $sheet 'Matched offline model render' $x 57 19 -Secondary
        Draw-Frame $sheet (Join-Path $frames "$($column + 1)-front.png") $x 91 618 870
    }
} else {
    $sheet = New-Sheet 1480 932
    Write-Label $sheet 'Riptide' 18 6 38
    Write-Label $sheet 'Design reference' 20 65 25
    Write-Label $sheet 'Supplied image, separate pose' 20 100 17 -Secondary
    Write-Label $sheet $labels[0] 508 65 25
    Write-Label $sheet 'Original mesh' 508 100 17 -Secondary
    Write-Label $sheet $labels[1] 996 65 25
    Write-Label $sheet 'Experimental mesh' 996 100 17 -Secondary
    Draw-Frame $sheet $reference 20 138 464 774
    Draw-Frame $sheet (Join-Path $frames '1-front.png') 508 138 464 774
    Draw-Frame $sheet (Join-Path $frames '2-front.png') 996 138 464 774
}
Save-Sheet $sheet 'front-review.png'

$sheet = New-Sheet 1552 1480
$viewKeys = @('three-quarter','side','rear','silhouette')
$viewTitles = @('Three-quarter','Side','Rear','Front silhouette')
foreach ($row in 0..1) {
    $y = 14 + 734 * $row
    $operator = $labels[$row]
    Write-Label $sheet $operator 18 $y 32
    foreach ($column in 0..3) {
        $x = 20 + $column * 382
        Write-Label $sheet $viewTitles[$column] $x ($y + 53) 20 -Secondary
        $file = '{0}-{1}.png' -f ($row + 1), $viewKeys[$column]
        Draw-Frame $sheet (Join-Path $frames $file) $x ($y + 95) 366 606
    }
}
Save-Sheet $sheet 'views-review.png'

$sheet = New-Sheet 1312 1702
Write-Label $sheet $labels[0] 18 12 34
Write-Label $sheet $labels[1] 664 12 34
$details = if ($CompareApproved) { @('face','shoulder') } else { @('face','carrier') }
$detailTitles = if ($CompareApproved) { @('Face','Collar and shoulder armor') } else { @('Head and helmet','Torso and equipment') }
foreach ($row in 0..1) {
    $y = 75 + $row * 810
    foreach ($column in 0..1) {
        $x = 20 + $column * 646
        Write-Label $sheet $detailTitles[$row] $x $y 20 -Secondary
        $file = '{0}-{1}.png' -f ($column + 1), $details[$row]
        Draw-Frame $sheet (Join-Path $frames $file) $x ($y + 37) 620 750
    }
}
Save-Sheet $sheet 'detail-review.png'

if ($CompareApproved) {
    $sheet = New-Sheet 1140 1240
    $kitViews = @('lower-kit','boot')
    $kitTitles = @('Thigh equipment','Boots')
    for ($column=0; $column -lt 2; $column++) {
        $x=20+$column*560
        Write-Label $sheet $labels[$column] $x 14 31
        for ($row=0; $row -lt 2; $row++) {
            $y=84+$row*580
            Write-Label $sheet $kitTitles[$row] $x ($y-24) 19 -Secondary
            $file='{0}-{1}.png' -f ($column+1),$kitViews[$row]
            Draw-Frame $sheet (Join-Path $frames $file) $x ($y+5) 460 541
        }
    }
    Save-Sheet $sheet 'equipment-review.png'
}

$sheet = New-Sheet 1296 1016
Write-Label $sheet 'Combat distance' 18 10 34
Write-Label $sheet '72-degree horizontal field of view. Each center crop preserves the original 1280 x 720 frame pixels.' 20 60 19 -Secondary
$distances = @(5, 10, 20, 30)
foreach ($column in 0..3) {
    $x = 20 + $column * 318
    Write-Label $sheet "$($distances[$column]) m" $x 103 25
    foreach ($row in 0..1) {
        $y = 152 + $row * 425
        $operator = $labels[$row]
        Write-Label $sheet $operator $x $y 18 -Secondary
        $file = '{0}-{1}m.png' -f ($row + 1), $distances[$column]
        $image = [Drawing.Bitmap]::new((Join-Path $frames $file))
        try {
            if ($image.Width -ne 1280 -or $image.Height -ne 720) { throw "Unexpected distance frame dimensions: $file" }
            $source = [Drawing.Rectangle]::new(490, 170, 300, 380)
            $crop = $image.Clone($source, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
            try { $sheet.Graphics.DrawImageUnscaled($crop, $x, ($y + 32)) }
            finally { $crop.Dispose() }
        }
        finally { $image.Dispose() }
    }
}
Save-Sheet $sheet 'distance-review.png'
