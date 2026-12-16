
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import './style.css';
import VideoCentre from './VideoCentre';
import CBTTest from './CBTTest';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

const supabase = url && anon
  ? createClient(url, anon)
  : null;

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

    const { data, error } = await supabase
      .from('materials')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Materials loading error:', error.message);
      return;
    }

    setItems(data || []);
  }

  async function checkAdmin(user) {
    if (!supabase || !user) {
      setIsAdmin(false);
      return;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.error('Admin check error:', error.message);
      setMessage('Admin verification failed: ' + error.message);
      setIsAdmin(false);
      return;
    }

    if (data?.role === 'admin') {
      setIsAdmin(true);
      setMessage('Admin access granted.');
    } else {
      setIsAdmin(false);
      setMessage('Admin permission not found.');
    }
  }

  useEffect(() => {
    if (!supabase) return;

    async function initialize() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        setMessage(error.message);
        return;
      }

      setSession(data.session);
      await checkAdmin(data.session?.user);
    }

    initialize();
    load();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        checkAdmin(newSession?.user);
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const filtered = useMemo(
    () =>
      items.filter(
        (x) =>
          `${x.title} ${x.description || ''} ${x.category}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (category === 'All' || x.category === category) &&
          (level === 'All' || x.level === level)
      ),
    [items, query, category, level]
  );

  async function login(e) {
    e.preventDefault();

    if (!supabase) {
      setMessage('Supabase is not configured.');
      return;
    }

    setBusy(true);
    setMessage('');

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setBusy(false);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage('Signed in. Checking administrator permission...');
    }
  }

  async function logout() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    setSession(null);
    setIsAdmin(false);
    setMessage('You have signed out.');
  }

  async function upload(e) {
    e.preventDefault();

    if (!supabase || !file || !isAdmin || !session?.user) {
      setMessage('Admin access or file is missing.');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setMessage('File size must not exceed 25 MB.');
      return;
    }

    setBusy(true);
    setMessage('Uploading...');

    const safeName = `${Date.now()}-${file.name.replace(
      /[^a-zA-Z0-9._-]/g,
      '-'
    )}`;

    const { error: storageError } = await supabase.storage
      .from('study-materials')
      .upload(safeName, file);

    if (storageError) {
      setMessage(storageError.message);
      setBusy(false);
      return;
    }

    const { data: publicData } = supabase.storage
      .from('study-materials')
      .getPublicUrl(safeName);

    const { error } = await supabase.from('materials').insert({
      title,
      description,
      category: itemCategory,
      level: itemLevel,
      file_name: file.name,
      file_url: publicData.publicUrl,
      uploaded_by: session.user.id
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage('Material uploaded successfully!');
      setTitle('');
      setDescription('');
      setFile(null);

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) fileInput.value = '';

      await load();
    }

    setBusy(false);
  }

  async function remove(item) {
    if (
      !supabase ||
      !isAdmin ||
      !window.confirm(`Delete "${item.title}"?`)
    ) {
      return;
    }

    const path = item.file_url?.split('/study-materials/')[1];

    if (path) {
      const { error: storageError } = await supabase.storage
        .from('study-materials')
        .remove([decodeURIComponent(path)]);

      if (storageError) {
        setMessage(storageError.message);
        return;
      }
    }

    const { error } = await supabase
      .from('materials')
      .delete()
      .eq('id', item.id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage('Material deleted.');
      await load();
    }
  }

  return (
    <>
      <header className="hero">
        <nav>
          <a className="brand" href="#top">
            EXCELLENT NURSE <span>by AK</span>
          </a>

          <button
            className="outline"
            onClick={() => setShowLogin(!showLogin)}
          >
            {isAdmin ? 'Admin panel' : 'Admin login'}
          </button>
        </nav>

        <div className="heroText" id="top">
          <p className="eyebrow">LEARN • PRACTISE • EXCEL</p>

          <h1>
            Your Nursing Journey
            <br />
            <em>Starts Here.</em>
          </h1>

          <p>
            Free learning resources for nursing students — lecture notes,
            past questions, clinical skills and more.
          </p>

          <a className="cta" href="#library">
            Explore study materials ↓
          </a>
        </div>

        <div className="heroMark">AK</div>
      </header>

      <main>
        <section className="welcome">
          <div>
            <p className="eyebrow green">WELCOME TO YOUR STUDY HUB</p>
            <h2>
              Knowledge that makes
              <br />
              excellent nurses.
            </h2>
          </div>

          <p>
            Find helpful learning materials to support your classes,
            clinical postings and examinations. Learn at your own pace
            and keep growing.
          </p>
        </section>

        {/* VIDEO CENTRE */}

        <VideoCentre
          supabase={supabase}
          isAdmin={isAdmin}
          session={session}
        />

        {/* CBT EXAMINATION CENTRE */}

        <section id="cbt-centre" className="cbt-section">
          <div className="sectionHead">
            <div>
              <p className="eyebrow green">TEST YOUR KNOWLEDGE</p>
              <h2>Computer Based Test</h2>
              <p>
                Practise nursing examinations and assess your knowledge.
              </p>
            </div>
          </div>

          {session?.user ? (
            <CBTTest
              supabase={supabase}
              user={session.user}
              isAdmin={isAdmin}
            />
          ) : (
            <div className="card setup">
              <h3>Sign in to access CBT</h3>
              <p>
                Please sign in to your account to take examinations.
                Contact the administrator if you need a student account.
              </p>
              <button
                className="cta"
                onClick={() => setShowLogin(true)}
              >
                Sign in
              </button>
            </div>
          )}
        </section>

        {/* ADMIN DASHBOARD */}

        {showLogin && (
          <section className="admin card">
            <div className="sectionHead">
              <div>
                <p className="eyebrow green">RESTRICTED ACCESS</p>
                <h2>
                  {isAdmin ? 'Administrator dashboard' : 'Admin sign in'}
                </h2>
              </div>

              {isAdmin && (
                <button className="outline dark" onClick={logout}>
                  Sign out
                </button>
              )}
            </div>

            {!session && (
              <form onSubmit={login} className="formGrid">
                <label>
                  Email
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>

                <label>
                  Password
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>

                <button className="cta" disabled={busy}>
                  {busy ? 'Signing in...' : 'Sign in'}
                </button>
              </form>
            )}

            {session && !isAdmin && (
              <p>
                Your account is signed in, but administrator permission
                has not been confirmed. Please check the message below.
              </p>
            )}

            {isAdmin && (
              <form onSubmit={upload} className="formGrid">
                <label>
                  Material title
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>

                <label>
                  Description
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>

                <label>
                  Category
                  <select
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                  >
                    {[
                      'Lecture Notes',
                      'Past Questions',
                      'Pharmacology',
                      'Clinical Skills',
                      'Care Plans',
                      'Other'
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Academic level
                  <select
                    value={itemLevel}
                    onChange={(e) => setItemLevel(e.target.value)}
                  >
                    {[
                      'All Levels',
                      '100 Level',
                      '200 Level',
                      '300 Level',
                      '400 Level',
                      '500 Level'
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>

                <label className="full">
                  Choose file (PDF, DOC, DOCX, PPT, PPTX or TXT; max 25 MB)
                  <input
                    type="file"
                    required
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                    onChange={(e) =>
                      setFile(e.target.files?.[0] || null)
                    }
                  />
                </label>

                <button className="cta" disabled={busy || !file}>
                  {busy ? 'Uploading...' : 'Upload material'}
                </button>
              </form>
            )}

            {message && <p className="notice">{message}</p>}
          </section>
        )}

        {/* RESOURCE LIBRARY */}

        <section id="library" className="library">
          <div className="sectionHead">
            <div>
              <p className="eyebrow green">THE RESOURCE LIBRARY</p>
              <h2>Study materials</h2>
            </div>

            <span className="count">{filtered.length} resources</span>
          </div>

          {!supabase && (
            <div className="setup card">
              <strong>Website setup is not finished yet.</strong>
              <p>
                Add your Supabase Project URL and publishable key to the
                hosting environment settings, then deploy again to
                activate the library and admin uploads.
              </p>
            </div>
          )}

          <div className="filters">
            <input
              className="search"
              placeholder="Search notes, topics, subjects..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {[
                'All',
                'Lecture Notes',
                'Past Questions',
                'Pharmacology',
                'Clinical Skills',
                'Care Plans',
                'Other'
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
            >
              {[
                'All',
                'All Levels',
                '100 Level',
                '200 Level',
                '300 Level',
                '400 Level',
                '500 Level'
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>

          <div className="cards">
            {filtered.map((item) => (
              <article className="material card" key={item.id}>
                <div className="fileIcon">PDF</div>

                <div className="tags">
                  <span>{item.category}</span>
                  <span>{item.level}</span>
                </div>

                <h3>{item.title}</h3>

                <p>
                  {item.description ||
                    'Study resource for nursing students.'}
                </p>

                <a
                  className="download"
                  href={item.file_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download material ↗
                </a>

                {isAdmin && (
                  <button
                    className="delete"
                    onClick={() => remove(item)}
                  >
                    Delete
                  </button>
                )}
              </article>
            ))}
          </div>

          {supabase && filtered.length === 0 && (
            <div className="empty">
              <div>✦</div>
              <h3>No materials found yet</h3>
              <p>
                Try another search, or check back when new resources
                are uploaded.
              </p>
            </div>
          )}
        </section>
      </main>

      <footer>
        <a className="brand" href="#top">
          EXCELLENT NURSE <span>by AK</span>
        </a>

        <p>Learn with purpose. Care with excellence.</p>

        <small>
          © {new Date().getFullYear()} Excellent Nurse by AK
        </small>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
