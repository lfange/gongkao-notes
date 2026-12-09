param([string]$Query, [int]$Top = 8)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
$qe = [uri]::EscapeDataString($Query)
$r = Invoke-WebRequest -Uri "https://cn.bing.com/search?q=$qe&setlang=zh-CN&cc=CN" -UserAgent $ua -TimeoutSec 25 -UseBasicParsing
$blocks = [regex]::Matches($r.Content, '<li class="b_algo".*?</li>', 'Singleline')
$i = 0
foreach ($b in $blocks) {
  if ($i++ -ge $Top) { break }
  $hm = [regex]::Match($b.Value, '<h2.*?<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', 'Singleline')
  $url = $hm.Groups[1].Value
  $t = ($hm.Groups[2].Value -replace '<[^>]+>', '')
  Write-Output ("$t`n  $url")
}
