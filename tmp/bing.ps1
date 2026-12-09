param([string[]]$Queries)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
foreach ($q in $Queries) {
  Write-Output "######## QUERY: $q"
  $qe = [uri]::EscapeDataString($q)
  try {
    $r = Invoke-WebRequest -Uri "https://cn.bing.com/search?q=$qe&setlang=zh-CN&cc=CN" -UserAgent $ua -TimeoutSec 25 -UseBasicParsing
    $blocks = [regex]::Matches($r.Content, '<li class="b_algo".*?</li>', 'Singleline')
    $i = 0
    foreach ($b in $blocks) {
      if ($i++ -ge 7) { break }
      $tm = [regex]::Match($b.Value, '<h2.*?>(.*?)</h2>', 'Singleline')
      $pm = [regex]::Match($b.Value, '<p.*?>(.*?)</p>', 'Singleline')
      $t = ($tm.Groups[1].Value -replace '<[^>]+>', '')
      $s = ($pm.Groups[1].Value -replace '<[^>]+>', '' -replace '\s+', ' ')
      Write-Output ("- " + $t)
      Write-Output ("  " + $s)
    }
  } catch {
    Write-Output ("ERR: " + $_.Exception.Message)
  }
}
