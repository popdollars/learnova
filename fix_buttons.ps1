$path = "src/App.tsx"
$content = Get-Content $path -Raw

# 1. Ensure the imports are there
if ($content -notmatch "Share2") {
    $content = $content -replace "Trash2", "Trash2, Share2"
}

# 2. Replace the button section inside the document list with explicit styling
$oldBlock = @"
                {d.url && (
                  <>
                    <button className="icon-btn" title="Share" onClick={(e) => { e.stopPropagation(); handleShare(d.url!, d.file_name) }}>
                      <Share2 size={18} />
                    </button>
                    <button className="icon-btn" title="Delete" onClick={(e) => { e.stopPropagation(); handleDelete(d.id, d.file_name) }} style={{ color: 'var(--danger)' }}>
                      <Trash2 size={18} />
                    </button>
                  </>
                )}
"@

$newBlock = @"
                {d.url && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleShare(d.url!, d.file_name) }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'var(--brand-soft)',
                        color: 'var(--brand)',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      title="Share Document"
                    >
                      <Share2 size={18} />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleDelete(d.id, d.file_name) }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        border: 'none',
                        background: '#FFF0F0',
                        color: 'var(--danger)',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      title="Delete Document"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )}
"@

if ($content -match "Share2 size=\{18\}") {
    $content = $content -replace "(?s)\{d\.url && \(\s*<>\s*<button className=\"icon-btn\" title=\"Share\".*?</>\s*\)\}", $newBlock
    Set-Content -Path $path -Value $content -NoNewline
    Write-Host "? NEW BUTTONS CREATED! Refresh your browser." -ForegroundColor Green
} else {
    Write-Host "? Could not find the button block." -ForegroundColor Red
}
