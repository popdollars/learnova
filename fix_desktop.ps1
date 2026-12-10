$path = "src/App.tsx"
$content = Get-Content $path -Raw

# 1. Fix imports to make sure Share2 is there
if ($content -notmatch "Share2") {
    $content = $content -replace "Trash2", "Trash2, Share2"
}

# 2. Make sure isMobileDevice exists
if ($content -notmatch "const isMobileDevice") {
    $mobileFunc = @"
const isMobileDevice = () => {
  if (typeof window === 'undefined') return false
  return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

"@
    $content = $content -replace "const getDeviceLabel =", "$mobileFunc`nconst getDeviceLabel ="
}

# 3. Replace the entire DocumentsPage with a clean, working version
$newDocPage = @"
// DOCUMENTS
function DocumentsPage() {
  const { api } = useApp()
  const [docs, setDocs] = useState<DocumentRecord[]>([])
  const [cat, setCat] = useState('All')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  const isMobile = isMobileDevice()

  const loadDocuments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api('/api/documents')
      setDocs(result.documents || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load documents.')
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    void loadDocuments()
  }, [loadDocuments])

  async function pollStatus(id: string) {
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000))
      try {
        const res = await api(`/api/documents/${id}/status`)
        const status = res.document?.processing_status
        if (status === 'completed' || status === 'failed') {
          await loadDocuments()
          if (status === 'failed') setError('Document processing failed.')
          return
        }
      } catch { /* keep polling */ }
    }
  }

  async function handleUpload(file?: File) {
    if (!file || uploading) return

    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'docx', 'txt'].includes(extension || '')) {
      setError('Only PDF, DOCX and TXT documents are supported.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('The maximum file size is 10 MB.')
      return
    }

    setUploading(true)
    setError('')

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', cat === 'Personal' ? 'Personal' : 'Course')

      const result = await api('/api/documents/upload', { method: 'POST', body: formData })
      if (!result.document?.id) throw new Error(result.message || 'The document could not be uploaded.')

      await loadDocuments()
      void pollStatus(result.document.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return
    
    try {
      await api(`/api/documents/${id}`, { method: 'DELETE' })
      await loadDocuments()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete document.')
    }
  }

  async function handleShare(url: string, name: string) {
    if (navigator.share) {
      try {
        await navigator.share({
          title: name,
          text: `Check out this document from Learnova: ${name}`,
          url: url,
        })
      } catch {
        // User cancelled share
      }
    } else {
      await navigator.clipboard.writeText(url)
      alert('Link copied to clipboard!')
    }
  }

  const filtered = cat === 'All'
    ? docs
    : cat === 'Personal'
      ? docs.filter(d => !d.course_id && d.category === 'Personal')
      : docs.filter(d => !!d.course_id || d.category === 'Course')

  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, margin: 0, letterSpacing: '-1px' }}>My Documents</h1>
      </div>

      {!isMobile && (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={e => { e.preventDefault(); setDragging(false) }}
          onDrop={e => { e.preventDefault(); setDragging(false); void handleUpload(e.dataTransfer.files?.[0]) }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragging ? 'var(--brand)' : 'var(--line)'}`,
            background: dragging ? 'var(--brand-soft)' : 'var(--surface)',
            borderRadius: 18,
            padding: 28,
            textAlign: 'center',
            cursor: uploading ? 'wait' : 'pointer',
            marginBottom: 20
          }}
        >
          <FolderOpen size={30} color="var(--brand)" />
          <strong style={{ display: 'block', marginTop: 10 }}>
            {uploading ? 'Uploading and processing...' : 'Drop a document here or click to upload'}
          </strong>
          <span style={{ display: 'block', color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>
            PDF, DOCX or TXT · Max 10 MB
          </span>
        </div>
      )}

      {error && (
        <div style={{ padding: 12, borderRadius: 10, background: '#FFF0F0', color: 'var(--danger)', marginBottom: 18 }}>
          {error}
          <button className="icon-btn" style={{ float: 'right' }} onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="chips" style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
        {['All', 'Course', 'Personal'].map(c => (
          <button
            key={c}
            className={`chip ${cat === c ? 'active' : ''}`}
            onClick={() => setCat(c)}
            style={{
              padding: '8px 16px',
              borderRadius: 30,
              border: '1px solid var(--line)',
              background: cat === c ? 'var(--brand-soft)' : 'var(--surface)',
              color: cat === c ? 'var(--brand)' : 'var(--muted)',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {c}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading label="Loading documents..." />
      ) : filtered.length ? (
        <div className="doc-list">
          {filtered.map(d => (
            <div className="doc-card" key={d.id}>
              <div 
                className="row-icon" 
                style={{ background: '#fff0f0', color: '#DF535B', cursor: d.url ? 'pointer' : 'default' }}
                onClick={() => d.url && window.open(d.url, '_blank')}
              >
                <FileText size={24} />
              </div>

              <div 
                className="row-main" 
                style={{ cursor: d.url ? 'pointer' : 'default' }}
                onClick={() => d.url && window.open(d.url, '_blank')}
              >
                <strong>{d.file_name}</strong>
                <span>
                  {typeof d.file_size === 'number' ? fmtSize(d.file_size) : 'Document'}
                  {' • '}
                  {d.category === 'Personal' ? 'Personal' : 'Course'}
                  {' • '}
                  {d.processing_status || 'Uploaded'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {d.processing_status === 'completed' ? (
                  <span className="badge success" style={{ marginRight: 4 }}>Ready</span>
                ) : d.processing_status === 'failed' ? (
                  <span className="badge danger" style={{ marginRight: 4 }}>Failed</span>
                ) : (
                  <span className="badge warn" style={{ marginRight: 4 }}>{d.processing_status || 'Pending'}</span>
                )}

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
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No documents yet"
          hint="Upload your first document. Jonathan can then answer questions using its contents."
        />
      )}

      <input
        type="file"
        ref={fileInputRef}
        accept=".pdf,.docx,.txt"
        onChange={e => void handleUpload(e.target.files?.[0])}
        style={{ display: 'none' }}
      />

      {isMobile && (
        <button 
          onClick={() => fileInputRef.current?.click()} 
          title="Upload Document" 
          disabled={uploading}
          style={{
            position: 'fixed',
            bottom: 80,
            right: 24,
            width: 56,
            height: 56,
            borderRadius: 28,
            background: 'var(--brand)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            border: 'none',
            zIndex: 50
          }}
        >
          {uploading ? <LoaderCircle className="spin" size={24} /> : <Plus size={24} />}
        </button>
      )}
    </div>
  )
}
"@

$pattern = "(?s)// DOCUMENTS.*?(?=// QUICK TEST)"
if ($content -match $pattern) {
    $content = $content -replace $pattern, "$newDocPage`n// QUICK TEST"
    Set-Content -Path $path -Value $content -NoNewline
    Write-Host "? Documents page updated! Share and Delete buttons will now appear on both laptop and phone." -ForegroundColor Green
} else {
    Write-Host "? Could not find DocumentsPage in src/App.tsx." -ForegroundColor Red
}
