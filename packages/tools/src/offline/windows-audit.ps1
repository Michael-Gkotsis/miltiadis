# windows-audit.ps1: what Windows itself blocks of the application (M0 plan 10.6, layer 3; S-18).
#
# `-Phase Begin` turns the firewall on, adds an outbound block rule for the application and one for a
# control program, and turns on failure auditing of the Filtering Platform. `-Phase End` writes one
# JSON line for each blocked connection or dropped packet (security events 5157 and 5152) since then,
# and puts the rules, the audit policy and the firewall profiles back. The caller (zero-request.ts)
# runs End in all cases, also after a Begin that failed half way. The control program must appear in
# the events, or the audit has proved nothing.
#
# Windows PowerShell 5.1, with administrator rights; without them it fails. It changes settings of the
# whole machine while it runs: meant for a machine that runs nothing else meanwhile.
param(
  [Parameter(Mandatory = $true)][ValidateSet('Begin', 'End')][string]$Phase,
  [Parameter(Mandatory = $true)][string]$State,
  [string]$Application,
  [string]$Control
)
$ErrorActionPreference = 'Stop'

# The audit subcategories by GUID, because their names are translated:
# "Filtering Platform Connection" and "Filtering Platform Packet Drop".
$subcategories = '{0CCE9226-69AE-11D9-BED3-505054503030}', '{0CCE9225-69AE-11D9-BED3-505054503030}'
$rules = 'miltiadis-offline-application', 'miltiadis-offline-control'
$policy = Join-Path $State 'audit-policy.csv'
$profiles = Join-Path $State 'firewall-profiles.json'
$since = Join-Path $State 'since.txt'

function Invoke-Auditpol([string[]]$Arguments) {
  & auditpol.exe @Arguments | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "auditpol $($Arguments -join ' ') ended with $LASTEXITCODE" }
}

try {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'needs administrator rights (firewall rules and the audit policy)'
  }

  if ($Phase -eq 'Begin') {
    Invoke-Auditpol '/backup', "/file:$policy"
    Get-NetFirewallProfile |
      ForEach-Object { New-Object psobject -Property @{ Name = "$($_.Name)"; Enabled = "$($_.Enabled)" } } |
      ConvertTo-Json | Set-Content -Path $profiles
    (Get-Date).ToString('o') | Set-Content -Path $since
    # A rule blocks nothing while its profile is off.
    Set-NetFirewallProfile -Profile Domain, Public, Private -Enabled True
    New-NetFirewallRule -Name $rules[0] -DisplayName $rules[0] -Direction Outbound -Program $Application -Action Block | Out-Null
    New-NetFirewallRule -Name $rules[1] -DisplayName $rules[1] -Direction Outbound -Program $Control -Action Block | Out-Null
    foreach ($id in $subcategories) { Invoke-Auditpol '/set', "/subcategory:$id", '/failure:enable' }
    exit 0
  }

  try {
    $from = [datetime]::Parse((Get-Content -Path $since))
    # No matching event is an error of Get-WinEvent; the control shows that the query works.
    $events = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5152, 5157; StartTime = $from } -ErrorAction SilentlyContinue)
    foreach ($record in $events) {
      $data = @{}
      foreach ($item in ([xml]$record.ToXml()).Event.EventData.Data) { $data[$item.Name] = $item.'#text' }
      New-Object psobject -Property @{
        id = $record.Id
        application = $data['Application']
        direction = $data['Direction']
        address = $data['DestAddress']
        port = $data['DestPort']
      } | ConvertTo-Json -Compress
    }
  }
  finally {
    foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue }
    if (Test-Path $policy) { Invoke-Auditpol '/restore', "/file:$policy" }
    if (Test-Path $profiles) {
      foreach ($saved in (Get-Content -Path $profiles -Raw | ConvertFrom-Json)) {
        Set-NetFirewallProfile -Name $saved.Name -Enabled $saved.Enabled
      }
    }
  }
  exit 0
}
catch {
  Write-Output "windows-audit: $_"
  exit 1
}
