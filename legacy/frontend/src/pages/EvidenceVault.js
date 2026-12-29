import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API = 'http://localhost:5000/api';

const EvidenceVault = ({ user }) => {
  const [cases, setCases]       = useState([]);
  const [selectedCase, setSC]   = useState(null);
  const [evidence, setEvidence] = useState([]);
  const [loading, setLoad]      = useState(false);
  const [uploading, setUploading] = useState(false);
  const [desc, setDesc]         = useState('');
  const [file, setFile]         = useState(null);
  const [verifyResult, setVerify] = useState(null);

  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };

  const fetchCases = useCallback(async () => {
    try {
      const tk = localStorage.getItem('token');
      const res = await axios.get(`${API}/cases`, { headers: { Authorization: `Bearer ${tk}` } });
      setCases(res.data.cases || []);
    } catch (e) { console.error(e); }
  }, []);

  const fetchEvidence = useCallback(async (caseId) => {
    try {
      setLoad(true);
      const tk = localStorage.getItem('token');
      const res = await axios.get(`${API}/evidence/case/${caseId}`, { headers: { Authorization: `Bearer ${tk}` } });
      setEvidence(res.data.evidence || []);
    } catch (e) { console.error(e); }
    finally { setLoad(false); }
  }, []);

  useEffect(() => { fetchCases(); }, [fetchCases]);
  useEffect(() => { if (selectedCase) fetchEvidence(selectedCase.id); }, [selectedCase, fetchEvidence]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file || !selectedCase) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('description', desc);
    try {
      setUploading(true);
      await axios.post(`${API}/evidence/case/${selectedCase.id}/upload`, fd, { headers: { ...headers, 'Content-Type': 'multipart/form-data' } });
      setFile(null); setDesc('');
      fetchEvidence(selectedCase.id);
    } catch (err) { alert(err.response?.data?.message || 'Upload failed'); }
    finally { setUploading(false); }
  };

  const handleVerify = async (id) => {
    try {
      const res = await axios.get(`${API}/evidence/${id}/verify`, { headers });
      setVerify(res.data);
    } catch (err) { alert('Verification failed'); }
  };

  const handleDownload = async (id, name) => {
    try {
      const res = await axios.get(`${API}/evidence/${id}/download`, { headers, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a'); link.href = url; link.setAttribute('download', name);
      document.body.appendChild(link); link.click(); link.remove();
    } catch (err) { alert('Download failed'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this evidence permanently?')) return;
    try { await axios.delete(`${API}/evidence/${id}`, { headers }); fetchEvidence(selectedCase.id); }
    catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024*1024) return (bytes/1024).toFixed(1) + ' KB';
    return (bytes/(1024*1024)).toFixed(1) + ' MB';
  };

  const getFileIcon = (type) => {
    if (!type) return '📄';
    if (type.startsWith('image')) return '🖼️';
    if (type.startsWith('video')) return '🎥';
    if (type.startsWith('audio')) return '🎵';
    if (type.includes('pdf'))    return '📕';
    if (type.includes('word') || type.includes('document')) return '📝';
    if (type.includes('sheet') || type.includes('excel'))   return '📊';
    if (type.includes('zip') || type.includes('compressed'))return '🗜️';
    return '📄';
  };

  return (
    <div style={s.container}>
      <div style={s.header}>
        <div><h2 style={s.title}>Digital Evidence Vault</h2><p style={s.sub}>Secure evidence storage with SHA-256 integrity & chain of custody</p></div>
      </div>

      <div style={s.layout}>
        {/* Case selector */}
        <div style={s.sidebar}>
          <div style={s.sideTitle}>SELECT CASE</div>
          <div style={s.caseList}>
            {cases.map(c=>(
              <div key={c.id} style={{...s.caseItem, ...(selectedCase?.id===c.id?s.caseItemActive:{})}} onClick={()=>{ setSC(c); setVerify(null); }}>
                <div style={s.caseNum}>{c.case_number}</div>
                <div style={s.caseTitle}>{c.title}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Evidence panel */}
        <div style={s.main}>
          {!selectedCase ? (
            <div style={s.noSelect} className="glass"><span style={s.noIcon}>🔒</span><p>Select a case to view its evidence vault</p></div>
          ) : (
            <>
              {/* Upload form */}
              <div style={s.uploadCard} className="glass">
                <div style={s.uploadTitle}>📎 UPLOAD EVIDENCE — {selectedCase.case_number}</div>
                <form onSubmit={handleUpload} style={s.uploadForm}>
                  <div style={s.dropZone} onClick={()=>document.getElementById('ev-file').click()}>
                    {file ? <><span style={s.fileIcon}>{getFileIcon(file.type)}</span><span style={s.fileName}>{file.name}</span><span style={s.fileSize}>({formatSize(file.size)})</span></> : <><span style={s.dropIcon}>☁️</span><span>Click to select file (max 100MB)</span></>}
                    <input id="ev-file" type="file" style={{display:'none'}} onChange={e=>setFile(e.target.files[0])} />
                  </div>
                  <input style={s.descInput} placeholder="Description (optional)" value={desc} onChange={e=>setDesc(e.target.value)} />
                  <button type="submit" style={s.uploadBtn} disabled={!file||uploading}>{uploading?'UPLOADING...':'UPLOAD & HASH'}</button>
                </form>
              </div>

              {/* Verify result */}
              {verifyResult && (
                <div style={{...s.verifyBanner, background: verifyResult.intact?'rgba(16,185,129,0.1)':'rgba(255,49,49,0.1)', border:`1px solid ${verifyResult.intact?'#10b981':'#FF3131'}44`}}>
                  <span style={{color: verifyResult.intact?'#10b981':'#FF3131', fontWeight:'700'}}>
                    {verifyResult.intact ? '✅ INTEGRITY VERIFIED — File is untampered' : '⚠️ TAMPER DETECTED — Hash mismatch!'}
                  </span>
                  <div style={s.hashRow}><span style={s.hashLabel}>Stored:</span><code style={s.hash}>{verifyResult.stored_hash}</code></div>
                  <div style={s.hashRow}><span style={s.hashLabel}>Current:</span><code style={{...s.hash, color: verifyResult.intact?'#10b981':'#FF3131'}}>{verifyResult.current_hash}</code></div>
                  <button style={s.closeVerify} onClick={()=>setVerify(null)}>✕</button>
                </div>
              )}

              {/* Evidence list */}
              <div style={s.evidenceList}>
                {loading ? <div style={s.empty}>Loading evidence...</div> :
                 evidence.length === 0 ? <div style={s.empty}>No evidence uploaded for this case</div> :
                 evidence.map(ev=>(
                  <div key={ev.id} style={s.evCard} className="glass">
                    <div style={s.evLeft}>
                      <span style={s.evIcon}>{getFileIcon(ev.file_type)}</span>
                      <div>
                        <div style={s.evName}>{ev.original_name}</div>
                        <div style={s.evMeta}>
                          <span>{formatSize(Number(ev.file_size))}</span>
                          <span style={s.dot}>·</span>
                          <span>{ev.file_type||'unknown'}</span>
                          <span style={s.dot}>·</span>
                          <span>{new Date(ev.createdAt).toLocaleString()}</span>
                        </div>
                        {ev.description && <div style={s.evDesc}>{ev.description}</div>}
                        <div style={s.hashLine}>SHA-256: <code style={s.miniHash}>{ev.sha256_hash?.slice(0,32)}...</code></div>
                        <div style={s.custodyLine}>Chain of Custody: <span style={s.custodyCount}>{(ev.chain_of_custody||[]).length} event(s)</span></div>
                      </div>
                    </div>
                    <div style={s.evActions}>
                      <button style={s.actionBtn} onClick={()=>handleDownload(ev.id, ev.original_name)}>⬇ Download</button>
                      <button style={s.actionBtn} onClick={()=>handleVerify(ev.id)}>🔍 Verify</button>
                      {user?.role==='admin' && !ev.is_sealed && <button style={s.delEvBtn} onClick={()=>handleDelete(ev.id)}>🗑 Delete</button>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const s = {
  container:{padding:'40px',maxWidth:'1400px',margin:'0 auto'},
  header:{marginBottom:'30px'},
  title:{fontSize:'28px',fontWeight:'800',color:'#fff',margin:0},
  sub:{color:'#666',marginTop:'6px',fontSize:'13px'},
  layout:{display:'grid',gridTemplateColumns:'280px 1fr',gap:'20px'},
  sidebar:{display:'flex',flexDirection:'column',gap:'0'},
  sideTitle:{fontSize:'11px',color:'#A0A0A0',fontWeight:'700',letterSpacing:'2px',marginBottom:'12px'},
  caseList:{display:'flex',flexDirection:'column',gap:'8px',maxHeight:'80vh',overflowY:'auto'},
  caseItem:{padding:'14px',borderRadius:'10px',cursor:'pointer',border:'1px solid rgba(255,255,255,0.05)',background:'rgba(255,255,255,0.02)',transition:'all 0.2s'},
  caseItemActive:{border:'1px solid rgba(255,49,49,0.4)',background:'rgba(255,49,49,0.05)'},
  caseNum:{fontSize:'11px',color:'#FF3131',fontWeight:'700',letterSpacing:'1px',marginBottom:'4px'},
  caseTitle:{fontSize:'13px',color:'#D1D1D1'},
  main:{display:'flex',flexDirection:'column',gap:'20px'},
  noSelect:{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',height:'300px',color:'#666',borderRadius:'12px'},
  noIcon:{fontSize:'48px',marginBottom:'15px'},
  uploadCard:{padding:'25px',borderRadius:'12px'},
  uploadTitle:{fontSize:'12px',color:'#A0A0A0',fontWeight:'700',letterSpacing:'1px',marginBottom:'15px'},
  uploadForm:{display:'flex',gap:'12px',alignItems:'center',flexWrap:'wrap'},
  dropZone:{flex:1,minWidth:'250px',padding:'15px 20px',border:'2px dashed rgba(255,255,255,0.1)',borderRadius:'10px',cursor:'pointer',display:'flex',alignItems:'center',gap:'10px',color:'#666',fontSize:'13px',transition:'border-color 0.2s'},
  fileIcon:{fontSize:'24px'},
  fileName:{color:'#fff',fontWeight:'500'},
  fileSize:{color:'#666',fontSize:'12px'},
  dropIcon:{fontSize:'24px'},
  descInput:{background:'rgba(255,255,255,0.05)',border:'1px solid rgba(255,255,255,0.1)',color:'#fff',padding:'12px 16px',borderRadius:'8px',fontSize:'13px',outline:'none',width:'200px'},
  uploadBtn:{background:'linear-gradient(135deg,#FF3131,#8B0000)',color:'#fff',border:'none',padding:'12px 24px',borderRadius:'8px',fontWeight:'700',fontSize:'12px',letterSpacing:'1px',cursor:'pointer',whiteSpace:'nowrap'},
  verifyBanner:{padding:'20px 25px',borderRadius:'12px',position:'relative',marginBottom:'5px'},
  hashRow:{display:'flex',gap:'10px',alignItems:'center',marginTop:'8px'},
  hashLabel:{fontSize:'11px',color:'#A0A0A0',width:'60px'},
  hash:{fontSize:'11px',color:'#D1D1D1',wordBreak:'break-all'},
  closeVerify:{position:'absolute',top:'15px',right:'15px',background:'transparent',border:'none',color:'#A0A0A0',cursor:'pointer',fontSize:'16px'},
  evidenceList:{display:'flex',flexDirection:'column',gap:'12px'},
  empty:{textAlign:'center',padding:'40px',color:'#666'},
  evCard:{padding:'20px 25px',borderRadius:'12px',display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:'20px'},
  evLeft:{display:'flex',gap:'16px',alignItems:'flex-start',flex:1},
  evIcon:{fontSize:'32px',marginTop:'2px'},
  evName:{fontSize:'15px',fontWeight:'600',color:'#fff',marginBottom:'5px'},
  evMeta:{fontSize:'12px',color:'#666',display:'flex',gap:'6px',alignItems:'center',marginBottom:'6px'},
  dot:{color:'#444'},
  evDesc:{fontSize:'12px',color:'#A0A0A0',marginBottom:'6px'},
  hashLine:{fontSize:'11px',color:'#555',marginBottom:'4px'},
  miniHash:{color:'#A0A0A0',fontSize:'11px'},
  custodyLine:{fontSize:'11px',color:'#555'},
  custodyCount:{color:'#10b981',fontWeight:'600'},
  evActions:{display:'flex',flexDirection:'column',gap:'8px',flexShrink:0},
  actionBtn:{background:'transparent',border:'1px solid rgba(255,255,255,0.1)',color:'#A0A0A0',padding:'8px 14px',borderRadius:'6px',fontSize:'11px',fontWeight:'600',cursor:'pointer',whiteSpace:'nowrap'},
  delEvBtn:{background:'transparent',border:'1px solid rgba(255,49,49,0.3)',color:'#FF3131',padding:'8px 14px',borderRadius:'6px',fontSize:'11px',fontWeight:'600',cursor:'pointer'},
};

export default EvidenceVault;
