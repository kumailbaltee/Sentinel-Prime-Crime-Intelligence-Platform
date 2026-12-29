import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API = 'http://localhost:5000/api';
const statusColor = { open:'#10b981', active:'#FF7A26', closed:'#666', suspended:'#FF3131' };
const priorityColor = { low:'#10b981', medium:'#FF7A26', high:'#FF3131', critical:'#8B0000' };

const CaseManagement = ({ user }) => {
  const [cases, setCases]   = useState([]);
  const [stats, setStats]   = useState({});
  const [loading, setLoad]  = useState(true);
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showMilestone, setShowMilestone] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [milestoneForm, setMilestoneForm] = useState({ title:'', description:'' });
  const [form, setForm] = useState({ title:'', description:'', fir_number:'', crime_type:'', status:'open', priority:'medium', location:'', incident_date:'', notes:'' });

  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };
  const canDelete = ['admin','commander'].includes(user?.role);

  const fetchAll = useCallback(async () => {
    try {
      setLoad(true);
      const tk = localStorage.getItem('token');
      const hdrs = { Authorization: `Bearer ${tk}` };
      const params = {};
      if (search)        params.search = search;
      if (filterStatus)  params.status = filterStatus;
      if (filterPriority)params.priority = filterPriority;
      const [cRes, sRes] = await Promise.all([
        axios.get(`${API}/cases`, { headers: hdrs, params }),
        axios.get(`${API}/cases/stats`, { headers: hdrs })
      ]);
      setCases(cRes.data.cases || []);
      setStats(sRes.data.stats || {});
    } catch (e) { console.error(e); }
    finally { setLoad(false); }
  }, [search, filterStatus, filterPriority]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try { await axios.post(`${API}/cases`, form, { headers }); setShowForm(false); fetchAll(); }
    catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  const handleStatusChange = async (id, status) => {
    try { await axios.put(`${API}/cases/${id}`, { status }, { headers }); fetchAll(); if (selected?.id === id) setSelected(prev=>({...prev,status})); }
    catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    try { await axios.post(`${API}/cases/${selected.id}/milestone`, milestoneForm, { headers }); setShowMilestone(false); setMilestoneForm({title:'',description:''}); fetchAll(); }
    catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this case permanently?')) return;
    try { await axios.delete(`${API}/cases/${id}`, { headers }); fetchAll(); setSelected(null); }
    catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  return (
    <div style={s.container}>
      <div style={s.header}>
        <div><h2 style={s.title}>Case & Investigation Management</h2><p style={s.sub}>Digital FIR, case tracking & officer assignments</p></div>
        <button style={s.addBtn} onClick={()=>{ setForm({title:'',description:'',fir_number:'',crime_type:'',status:'open',priority:'medium',location:'',incident_date:'',notes:''}); setShowForm(true); }}>+ NEW CASE</button>
      </div>

      {/* Stats */}
      <div style={s.statsGrid}>
        {[['Total',stats.total||0,'#fff'],['Open',stats.open||0,'#10b981'],['Active',stats.active||0,'#FF7A26'],['Closed',stats.closed||0,'#666'],['Critical',stats.critical||0,'#FF3131']].map(([l,v,c])=>(
          <div key={l} style={s.statCard} className="glass"><div style={s.statLabel}>{l}</div><div style={{...s.statVal,color:c}}>{v}</div></div>
        ))}
      </div>

      {/* Filters */}
      <div style={s.filterBar} className="glass">
        <input style={s.searchInput} placeholder="🔍  Search case number, title, crime type, FIR..." value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==='Enter'&&fetchAll()} />
        <select style={s.select} value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}>
          <option value="">All Status</option>
          {['open','active','closed','suspended'].map(v=><option key={v} value={v}>{v}</option>)}
        </select>
        <select style={s.select} value={filterPriority} onChange={e=>setFilterPriority(e.target.value)}>
          <option value="">All Priority</option>
          {['low','medium','high','critical'].map(v=><option key={v} value={v}>{v}</option>)}
        </select>
        <button style={s.searchBtn} onClick={fetchAll}>SEARCH</button>
      </div>

      <div style={s.mainLayout}>
        {/* Cases List */}
        <div style={s.caseList}>
          {loading ? <div style={s.empty}>Loading cases...</div> : cases.length === 0 ? <div style={s.empty}>No cases found</div> : cases.map(c=>(
            <div key={c.id} style={{...s.caseCard, ...(selected?.id===c.id?s.caseCardActive:{})}} className="glass" onClick={()=>setSelected(c)}>
              <div style={s.caseTop}>
                <span style={s.caseNum}>{c.case_number}</span>
                <span style={{...s.badge, background:priorityColor[c.priority]+'22', color:priorityColor[c.priority], border:`1px solid ${priorityColor[c.priority]}44`}}>{c.priority.toUpperCase()}</span>
              </div>
              <div style={s.caseTitle}>{c.title}</div>
              <div style={s.caseMeta}>
                <span style={{...s.statusBadge, background:statusColor[c.status]+'22', color:statusColor[c.status]}}>{c.status.toUpperCase()}</span>
                <span style={s.caseDate}>{c.incident_date || 'No date'}</span>
              </div>
              {c.crime_type && <div style={s.crimeType}>{c.crime_type}</div>}
            </div>
          ))}
        </div>

        {/* Case Detail */}
        <div style={s.detail} className="glass">
          {!selected ? (
            <div style={s.noSelect}><span style={s.noSelectIcon}>📋</span><p>Select a case to view details</p></div>
          ) : (
            <>
              <div style={s.detailHeader}>
                <div>
                  <div style={s.detailNum}>{selected.case_number}</div>
                  <h3 style={s.detailTitle}>{selected.title}</h3>
                </div>
                <div style={s.detailActions}>
                  <select style={s.statusSelect} value={selected.status} onChange={e=>handleStatusChange(selected.id,e.target.value)}>
                    {['open','active','closed','suspended'].map(v=><option key={v} value={v}>{v.toUpperCase()}</option>)}
                  </select>
                  {canDelete && <button style={s.delBtn} onClick={()=>handleDelete(selected.id)}>DELETE</button>}
                </div>
              </div>
              <div style={s.detailGrid}>
                {[['FIR Number',selected.fir_number||'—'],['Crime Type',selected.crime_type||'—'],['Location',selected.location||'—'],['Incident Date',selected.incident_date||'—'],['Priority',selected.priority?.toUpperCase()],['Created',new Date(selected.createdAt).toLocaleDateString()]].map(([k,v])=>(
                  <div key={k} style={s.detailField}><div style={s.detailKey}>{k}</div><div style={s.detailVal}>{v}</div></div>
                ))}
              </div>
              {selected.description && <div style={s.section}><div style={s.sectionTitle}>DESCRIPTION</div><p style={s.desc}>{selected.description}</p></div>}
              {selected.notes       && <div style={s.section}><div style={s.sectionTitle}>NOTES</div><p style={s.desc}>{selected.notes}</p></div>}
              <div style={s.section}>
                <div style={s.sectionHeader}>
                  <div style={s.sectionTitle}>MILESTONES ({(selected.milestones||[]).length})</div>
                  <button style={s.milestoneBtn} onClick={()=>setShowMilestone(true)}>+ ADD</button>
                </div>
                {(selected.milestones||[]).length === 0 ? <div style={s.emptySection}>No milestones yet</div> :
                  selected.milestones.map((m,i)=>(
                    <div key={i} style={s.milestone}>
                      <div style={s.mDot}/>
                      <div><div style={s.mTitle}>{m.title}</div><div style={s.mDesc}>{m.description}</div><div style={s.mTime}>{new Date(m.timestamp).toLocaleString()}</div></div>
                    </div>
                  ))
                }
              </div>
            </>
          )}
        </div>
      </div>

      {/* New Case Modal */}
      {showForm && (
        <div style={s.overlay} onClick={()=>setShowForm(false)}>
          <div style={s.modal} className="glass" onClick={e=>e.stopPropagation()}>
            <div style={s.modalHeader}><h3 style={s.modalTitle}>Register New Case</h3><button style={s.closeBtn} onClick={()=>setShowForm(false)}>✕</button></div>
            <form onSubmit={handleCreate} style={s.form}>
              <div style={s.formGrid}>
                {[['title','Case Title *','text'],['fir_number','FIR Number','text'],['crime_type','Crime Type','text'],['location','Location','text'],['incident_date','Incident Date','date']].map(([k,l,t])=>(
                  <div key={k} style={s.field}><label style={s.flabel}>{l}</label><input style={s.finput} type={t} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} required={k==='title'} /></div>
                ))}
                <div style={s.field}><label style={s.flabel}>Priority</label>
                  <select style={s.finput} value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}>
                    {['low','medium','high','critical'].map(v=><option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div style={s.field}><label style={s.flabel}>Description</label><textarea style={{...s.finput,height:'80px',resize:'vertical'}} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} /></div>
              <div style={s.field}><label style={s.flabel}>Notes</label><textarea style={{...s.finput,height:'60px',resize:'vertical'}} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
              <div style={s.factions}><button type="button" style={s.cancelBtn} onClick={()=>setShowForm(false)}>CANCEL</button><button type="submit" style={s.addBtn}>CREATE CASE</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Milestone Modal */}
      {showMilestone && (
        <div style={s.overlay} onClick={()=>setShowMilestone(false)}>
          <div style={{...s.modal,width:'450px'}} className="glass" onClick={e=>e.stopPropagation()}>
            <div style={s.modalHeader}><h3 style={s.modalTitle}>Add Milestone</h3><button style={s.closeBtn} onClick={()=>setShowMilestone(false)}>✕</button></div>
            <form onSubmit={handleAddMilestone} style={s.form}>
              <div style={s.field}><label style={s.flabel}>Milestone Title *</label><input style={s.finput} value={milestoneForm.title} onChange={e=>setMilestoneForm({...milestoneForm,title:e.target.value})} required /></div>
              <div style={s.field}><label style={s.flabel}>Description</label><textarea style={{...s.finput,height:'80px'}} value={milestoneForm.description} onChange={e=>setMilestoneForm({...milestoneForm,description:e.target.value})} /></div>
              <div style={s.factions}><button type="button" style={s.cancelBtn} onClick={()=>setShowMilestone(false)}>CANCEL</button><button type="submit" style={s.addBtn}>ADD</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const s = {
  container:{padding:'40px',maxWidth:'1400px',margin:'0 auto'},
  header:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'30px'},
  title:{fontSize:'28px',fontWeight:'800',color:'#fff',margin:0},
  sub:{color:'#666',marginTop:'6px',fontSize:'13px'},
  addBtn:{background:'linear-gradient(135deg,#FF3131,#8B0000)',color:'#fff',border:'none',padding:'12px 24px',borderRadius:'8px',fontWeight:'700',fontSize:'12px',letterSpacing:'1px',cursor:'pointer'},
  statsGrid:{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:'15px',marginBottom:'25px'},
  statCard:{padding:'20px',textAlign:'center',borderRadius:'12px'},
  statLabel:{fontSize:'10px',color:'#A0A0A0',letterSpacing:'1px',textTransform:'uppercase'},
  statVal:{fontSize:'30px',fontWeight:'800',marginTop:'6px'},
  filterBar:{display:'flex',gap:'12px',padding:'16px 20px',borderRadius:'12px',marginBottom:'20px',alignItems:'center',flexWrap:'wrap'},
  searchInput:{flex:1,minWidth:'250px',background:'transparent',border:'1px solid rgba(255,255,255,0.1)',color:'#fff',padding:'10px 15px',borderRadius:'8px',fontSize:'14px',outline:'none'},
  select:{background:'#111',border:'1px solid rgba(255,255,255,0.1)',color:'#A0A0A0',padding:'10px 12px',borderRadius:'8px',fontSize:'13px',cursor:'pointer',outline:'none'},
  searchBtn:{background:'#FF3131',color:'#fff',border:'none',padding:'10px 20px',borderRadius:'8px',fontWeight:'700',fontSize:'12px',letterSpacing:'1px',cursor:'pointer'},
  mainLayout:{display:'grid',gridTemplateColumns:'380px 1fr',gap:'20px'},
  caseList:{display:'flex',flexDirection:'column',gap:'12px',maxHeight:'70vh',overflowY:'auto'},
  caseCard:{padding:'20px',borderRadius:'12px',cursor:'pointer',border:'1px solid rgba(255,255,255,0.05)',transition:'all 0.2s'},
  caseCardActive:{border:'1px solid rgba(255,49,49,0.4)',background:'rgba(255,49,49,0.05)'},
  caseTop:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'8px'},
  caseNum:{fontSize:'12px',color:'#FF3131',fontWeight:'700',letterSpacing:'1px'},
  badge:{padding:'3px 8px',borderRadius:'20px',fontSize:'10px',fontWeight:'700',letterSpacing:'1px'},
  caseTitle:{fontSize:'15px',fontWeight:'600',color:'#fff',marginBottom:'10px'},
  caseMeta:{display:'flex',gap:'10px',alignItems:'center'},
  statusBadge:{padding:'3px 8px',borderRadius:'4px',fontSize:'10px',fontWeight:'700'},
  caseDate:{fontSize:'12px',color:'#666'},
  crimeType:{fontSize:'12px',color:'#A0A0A0',marginTop:'6px'},
  detail:{padding:'30px',borderRadius:'12px',minHeight:'500px'},
  noSelect:{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',height:'300px',color:'#666'},
  noSelectIcon:{fontSize:'48px',marginBottom:'15px'},
  detailHeader:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'25px',paddingBottom:'20px',borderBottom:'1px solid rgba(255,255,255,0.05)'},
  detailNum:{fontSize:'12px',color:'#FF3131',fontWeight:'700',letterSpacing:'2px',marginBottom:'5px'},
  detailTitle:{fontSize:'22px',fontWeight:'700',color:'#fff',margin:0},
  detailActions:{display:'flex',gap:'10px',alignItems:'center'},
  statusSelect:{background:'#111',border:'1px solid rgba(255,255,255,0.1)',color:'#A0A0A0',padding:'8px 12px',borderRadius:'8px',fontSize:'12px',fontWeight:'700',cursor:'pointer',outline:'none'},
  delBtn:{background:'transparent',border:'1px solid rgba(255,49,49,0.3)',color:'#FF3131',padding:'8px 16px',borderRadius:'8px',fontSize:'11px',fontWeight:'700',cursor:'pointer'},
  detailGrid:{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'16px',marginBottom:'25px'},
  detailField:{padding:'14px',background:'rgba(255,255,255,0.03)',borderRadius:'8px'},
  detailKey:{fontSize:'10px',color:'#666',fontWeight:'600',letterSpacing:'1px',textTransform:'uppercase',marginBottom:'6px'},
  detailVal:{fontSize:'14px',color:'#D1D1D1',fontWeight:'500'},
  section:{marginBottom:'25px'},
  sectionHeader:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'12px'},
  sectionTitle:{fontSize:'11px',color:'#A0A0A0',fontWeight:'700',letterSpacing:'2px',textTransform:'uppercase'},
  milestoneBtn:{background:'transparent',border:'1px solid rgba(255,255,255,0.15)',color:'#A0A0A0',padding:'5px 12px',borderRadius:'6px',fontSize:'11px',cursor:'pointer'},
  desc:{color:'#A0A0A0',fontSize:'14px',lineHeight:'1.6',margin:0},
  emptySection:{color:'#444',fontSize:'13px',fontStyle:'italic'},
  milestone:{display:'flex',gap:'15px',marginBottom:'15px',alignItems:'flex-start'},
  mDot:{width:'10px',height:'10px',borderRadius:'50%',background:'#FF3131',marginTop:'4px',flexShrink:0,boxShadow:'0 0 6px #FF3131'},
  mTitle:{fontSize:'14px',fontWeight:'600',color:'#fff',marginBottom:'3px'},
  mDesc:{fontSize:'13px',color:'#A0A0A0',marginBottom:'4px'},
  mTime:{fontSize:'11px',color:'#555'},
  empty:{textAlign:'center',padding:'40px',color:'#666'},
  overlay:{position:'fixed',inset:0,background:'rgba(0,0,0,0.85)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center',backdropFilter:'blur(4px)'},
  modal:{width:'650px',maxWidth:'95vw',maxHeight:'90vh',overflowY:'auto',padding:'35px',borderRadius:'16px',border:'1px solid rgba(255,49,49,0.2)'},
  modalHeader:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'25px',paddingBottom:'15px',borderBottom:'1px solid rgba(255,255,255,0.05)'},
  modalTitle:{fontSize:'20px',fontWeight:'700',color:'#fff',margin:0},
  closeBtn:{background:'transparent',border:'none',color:'#fff',fontSize:'20px',cursor:'pointer'},
  form:{display:'flex',flexDirection:'column',gap:'16px'},
  formGrid:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'16px'},
  field:{display:'flex',flexDirection:'column',gap:'6px'},
  flabel:{fontSize:'11px',color:'#A0A0A0',fontWeight:'600',letterSpacing:'1px',textTransform:'uppercase'},
  finput:{background:'rgba(255,255,255,0.05)',border:'1px solid rgba(255,255,255,0.1)',color:'#fff',padding:'10px 14px',borderRadius:'8px',fontSize:'14px',outline:'none'},
  factions:{display:'flex',gap:'12px',justifyContent:'flex-end',marginTop:'8px'},
  cancelBtn:{background:'transparent',border:'1px solid rgba(255,255,255,0.15)',color:'#A0A0A0',padding:'12px 24px',borderRadius:'8px',fontWeight:'600',fontSize:'12px',letterSpacing:'1px',cursor:'pointer'},
};

export default CaseManagement;
