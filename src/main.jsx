
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && anon ? createClient(url, anon) : null;

function App() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [level, setLevel] = useState('All');
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [itemCategory, setItemCategory] = useState('Lecture Notes');
  const [itemLevel, setItemLevel] = useState('All Levels');
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase.from('materials').select('*').order('created_at', { ascending: false });
    if (!error) setItems(data || []);
  }

  async function checkAdmin(user) {
    if (!supabase || !user) { setIsAdmin(false); return; }
    const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    setIsAdmin(data?.role === 'admin');
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      checkAdmin(data.session?.user);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      checkAdmin(s?.user);
    });
    load();
    return () => listener.subscription.unsubscribe();
  }, []);

  const filtered = useMemo(() => items.filter(x =>
    `${x.title} ${x.description || ''} ${x.category}`.toLowerCase().includes(query.toLowerCase()) &&
    (category === 'All' || x.category === category) &&
    (level === 'All' || x.level === level)
  ), [items, query, category, level]);

  async function login(e) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    setMessage(error ? error.message : 'Signed in.');
  }

  async function logout() {
    await supabase?.auth.signOut();
    setIsAdmin(false);
  }

  async function upload(e) {
    e.preventDefault();
    if (!supabase || !file || !isAdmin) return;
    setBusy(true);
    setMessage('Uploading…');
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
    const { error: storageError } = await supabase.storage.from('study-materials').upload(safeName, file);
    if (storageError) {
      setMessage(storageError.message);
      setBusy(false);
      return;
    }
    const { data: publicData } = supabase.storage.from('study-materials').getPublicUrl(safeName);
    const { error } = await supabase.from('materials').insert({
      title, description, category: itemCategory, level: itemLevel,
      file_name: file.name, file_url: publicData.publicUrl, uploaded_by: session.user.id
    });
    setMessage(error ? error.message : 'Material uploaded successfully.');
    if (!error) {
      setTitle('');
      setDescription('');
      setFile(null);
      load();
    }
    setBusy(false);
  }

  async function remove(item) {
    if (!supabase || !isAdmin || !confirm(`Delete “${item.title}”?`)) return;
    const path = item.file_url?.split('/study-materials/')[1];
    if (path) await supabase.storage.from('study-materials').remove([decodeURIComponent(path)]);
    const { error } = await supabase.from('materials').delete().eq('id', item.id);
    setMessage(error ? error.message : 'Material deleted.');
    load();
  }

  return <>
    <header className="hero">
      <nav>
        <a className="brand" href="#top">EXCELLENT NURSE <span>by AK</span></a>
        <button className="outline" onClick={() => setShowLogin(!showLogin)}>
          {isAdmin ? 'Admin panel' : 'Admin login'}
        </button>
      </nav>
      <div className="heroText" id="top">
        <p className="eyebrow">LEARN • PRACTISE • EXCEL</p>
        <h1>Your Nursing Journey<br/><em>Starts Here.</em></h1>
        <p>Free learning resources for nursing students — lecture notes, past questions, clinical skills and more.</p>
        <a className="cta" href="#library">Explore study materials ↓</a>
      </div>
      <div className="heroMark">AK</div>
    </header>

    <main>
      <section className="welcome">
        <div>
          <p className="eyebrow green">WELCOME TO YOUR STUDY HUB</p>
          <h2>Knowledge that makes<br/>excellent nurses.</h2>
        </div>
        <p>Find helpful learning materials to support your classes, clinical postings and examinations. Learn at your own pace and keep growing.</p>
      </section>

      {showLogin && <section className="admin card">
        <div className="sectionHead">
          <div>
            <p className="eyebrow green">RESTRICTED ACCESS</p>
            <h2>{isAdmin ? 'Administrator dashboard' : 'Admin sign in'}</h2>
          </div>
          {isAdmin && <button className="outline dark" onClick={logout}>Sign out</button>}
        </div>

        {!session && <form onSubmit={login} className="formGrid">
          <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
          <label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
          <button className="cta" disabled={busy}>Sign in</button>
        </form>}

        {isAdmin && <form onSubmit={upload} className="formGrid">
          <label>Material title<input required value={title} onChange={e=>setTitle(e.target.value)} /></label>
          <label>Description<input value={description} onChange={e=>setDescription(e.target.value)} /></label>
          <label>Category<select value={itemCategory} onChange={e=>setItemCategory(e.target.value)}>{['Lecture Notes','Past Questions','Pharmacology','Clinical Skills','Care Plans','Other'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Academic level<select value={itemLevel} onChange={e=>setItemLevel(e.target.value)}>{['All Levels','100 Level','200 Level','300 Level','400 Level','500 Level'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label className="full">Choose file (PDF, DOC, DOCX, PPT, PPTX or TXT; max 25 MB)<input type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.txt" onChange={e=>setFile(e.target.files?.[0] || null)} /></label>
          <button className="cta" disabled={busy || !file}>Upload material</button>
        </form>}
        {message && <p className="notice">{message}</p>}
      </section>}

      <section id="library" className="library">
        <div className="sectionHead">
          <div>
            <p className="eyebrow green">THE RESOURCE LIBRARY</p>
            <h2>Study materials</h2>
          </div>
          <span className="count">{filtered.length} resources</span>
        </div>

        {!supabase && <div className="setup card">
          <strong>Website setup is not finished yet.</strong>
          <p>Add your Supabase Project URL and anon key to the hosting environment settings, then deploy again to activate the library and admin uploads.</p>
        </div>}

        <div className="filters">
          <input className="search" placeholder="Search notes, topics, subjects…" value={query} onChange={e=>setQuery(e.target.value)}/>
          <select value={category} onChange={e=>setCategory(e.target.value)}>{['All','Lecture Notes','Past Questions','Pharmacology','Clinical Skills','Care Plans','Other'].map(v=><option key={v}>{v}</option>)}</select>
          <select value={level} onChange={e=>setLevel(e.target.value)}>{['All','All Levels','100 Level','200 Level','300 Level','400 Level','500 Level'].map(v=><option key={v}>{v}</option>)}</select>
        </div>

        <div className="cards">
          {filtered.map(item=><article className="material card" key={item.id}>
            <div className="fileIcon">PDF</div>
            <div className="tags"><span>{item.category}</span><span>{item.level}</span></div>
            <h3>{item.title}</h3>
            <p>{item.description || 'Study resource for nursing students.'}</p>
            <a className="download" href={item.file_url} target="_blank" rel="noreferrer">Download material ↗</a>
            {isAdmin && <button className="delete" onClick={()=>remove(item)}>Delete</button>}
          </article>)}
        </div>

        {supabase && filtered.length===0 && <div className="empty">
          <div>✦</div><h3>No materials found yet</h3>
          <p>Try another search, or check back when new resources are uploaded.</p>
        </div>}
      </section>
    </main>

    <footer>
      <a className="brand" href="#top">EXCELLENT NURSE <span>by AK</span></a>
      <p>Learn with purpose. Care with excellence.</p>
      <small>© {new Date().getFullYear()} Excellent Nurse by AK</small>
    </footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
