

import React, { useEffect, useState } from 'react';

function getEmbedUrl(url) {
  try {
    const parsed = new URL(url);

    if (
      parsed.hostname === 'youtu.be' ||
      parsed.hostname.endsWith('youtube.com')
    ) {
      let id = '';

      if (parsed.hostname === 'youtu.be') {
        id = parsed.pathname.slice(1);
      } else if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v') || '';
      } else {
        id = parsed.pathname.split('/')[2] || '';
      }

      if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;

      return `https://www.youtube-nocookie.com/embed/${id}`;
    }

    if (
      parsed.hostname === 'vimeo.com' ||
      parsed.hostname === 'www.vimeo.com'
    ) {
      const id = parsed.pathname.split('/').filter(Boolean).pop();

      if (!/^\d+$/.test(id || '')) return null;

      return `https://player.vimeo.com/video/${id}`;
    }

    return null;
  } catch {
    return null;
  }
}

export default function VideoCentre({
  supabase,
  isAdmin,
  session
}) {
  const [videos, setVideos] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('Anatomy and Physiology');
  const [level, setLevel] = useState('All Levels');
  const [videoUrl, setVideoUrl] = useState('');
  const [published, setPublished] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadVideos() {
    if (!supabase) return;

    const { data, error } = await supabase
      .from('video_lessons')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setMessage(error.message);
      return;
    }

    setVideos(data || []);
  }

  useEffect(() => {
    loadVideos();
  }, [supabase]);

  async function addVideo(e) {
    e.preventDefault();

    if (!supabase || !isAdmin || !session?.user) {
      setMessage('Administrator access is required.');
      return;
    }

    const url = videoUrl.trim();

    if (!/^https:\/\//i.test(url)) {
      setMessage('Please enter a secure HTTPS video link.');
      return;
    }

    let parsed;

    try {
      parsed = new URL(url);
    } catch {
      setMessage('Invalid video URL.');
      return;
    }

    const youtube = getEmbedUrl(url);
    const directVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(
      parsed.pathname + parsed.search
    );

    if (!youtube && !directVideo) {
      setMessage(
        'Use a valid YouTube, Vimeo or direct MP4/WebM video link.'
      );
      return;
    }

    setBusy(true);
    setMessage('Saving video lesson...');

    const { error } = await supabase
      .from('video_lessons')
      .insert({
        title,
        description,
        subject,
        level,
        video_url: url,
        published,
        uploaded_by: session.user.id
      });

    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage('Video lesson added successfully!');

    setTitle('');
    setDescription('');
    setVideoUrl('');
    setPublished(true);

    await loadVideos();
  }

  const filtered = videos.filter((video) =>
    `${video.title} ${video.description || ''} ${video.subject}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  async function deleteVideo(video) {
    if (!isAdmin) return;

    if (!window.confirm(`Delete "${video.title}"?`)) return;

    const { error } = await supabase
      .from('video_lessons')
      .delete()
      .eq('id', video.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setSelected(null);
    setMessage('Video deleted.');
    await loadVideos();
  }

  function VideoPlayer({ video }) {
    const embed = getEmbedUrl(video.video_url);

    if (embed) {
      return (
        <iframe
          src={embed}
          title={video.title}
          style={styles.frame}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    return (
      <video
        controls
        playsInline
        preload="metadata"
        style={styles.frame}
      >
        <source src={video.video_url} />
        Your browser does not support video playback.
      </video>
    );
  }

  return (
    <section style={styles.container} id="video-centre">
      <div style={styles.heading}>
        <span style={styles.eyebrow}>EXCELLENT NURSE BY AK</span>
        <h2 style={styles.title}>Video Learning Centre</h2>
        <p style={styles.subtitle}>
          Watch nursing lessons, improve your clinical knowledge
          and learn at your own pace.
        </p>
      </div>

      {isAdmin && (
        <div style={styles.adminBox}>
          <h3>Add a new video lesson</h3>

          <form onSubmit={addVideo} style={styles.form}>
            <label style={styles.label}>
              Video title
              <input
                required
                style={styles.input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Anatomy of the Human Heart"
              />
            </label>

            <label style={styles.label}>
              Description
              <textarea
                style={styles.input}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this lesson..."
                rows={3}
              />
            </label>

            <label style={styles.label}>
              Subject
              <select
                style={styles.input}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {[
                  'Anatomy and Physiology',
                  'Medical Surgical Nursing',
                  'Fundamentals of Nursing',
                  'Pharmacology',
                  'Community Health Nursing',
                  'Paediatric Nursing',
                  'Midwifery',
                  'Clinical Skills',
                  'Other'
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>

            <label style={styles.label}>
              Academic level
              <select
                style={styles.input}
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              >
                {[
                  'All Levels',
                  '100 Level',
                  '200 Level',
                  '300 Level',
                  '400 Level',
                  '500 Level'
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>

            <label style={styles.label}>
              YouTube, Vimeo or direct video URL
              <input
                required
                type="url"
                style={styles.input}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </label>

            <label style={styles.check}>
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
              />
              Publish immediately for students
            </label>

            <button
              type="submit"
              disabled={busy}
              style={styles.button}
            >
              {busy ? 'Saving...' : 'Add video lesson'}
            </button>
          </form>
        </div>
      )}

      {message && (
        <p style={styles.message}>{message}</p>
      )}

      <div style={styles.searchBox}>
        <input
          style={styles.input}
          placeholder="Search video lessons..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {selected && (
        <div style={styles.playerBox}>
          <button
            style={styles.backButton}
            onClick={() => setSelected(null)}
          >
            ← Back to videos
          </button>

          <VideoPlayer video={selected} />

          <h3>{selected.title}</h3>
          <p>{selected.description}</p>
          <span style={styles.tag}>{selected.subject}</span>

          {isAdmin && (
            <button
              style={styles.deleteButton}
              onClick={() => deleteVideo(selected)}
            >
              Delete video
            </button>
          )}
        </div>
      )}

      {!selected && (
        <>
          <h3 style={styles.subheading}>
            Available video lessons ({filtered.length})
          </h3>

          {filtered.length === 0 ? (
            <div style={styles.empty}>
              <h3>No video lessons available yet.</h3>
              <p>New nursing lessons will appear here.</p>
            </div>
          ) : (
            <div style={styles.grid}>
              {filtered.map((video) => (
                <article key={video.id} style={styles.card}>
                  <div style={styles.videoIcon}>
                    <span>▶</span>
                  </div>

                  <span style={styles.tag}>{video.subject}</span>

                  <h3>{video.title}</h3>

                  <p>
                    {video.description ||
                      'Nursing educational video lesson.'}
                  </p>

                  <small>{video.level}</small>

                  <button
                    style={styles.button}
                    onClick={() => setSelected(video)}
                  >
                    Watch lesson →
                  </button>

                  {isAdmin && (
                    <button
                      style={styles.deleteButton}
                      onClick={() => deleteVideo(video)}
                    >
                      Delete
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const styles = {
  container: {
    maxWidth: '1100px',
    margin: '50px auto',
    padding: '20px',
    color: '#24382d'
  },
  heading: {
    textAlign: 'center',
    marginBottom: '30px'
  },
  eyebrow: {
    color: '#21865b',
    fontWeight: 'bold',
    fontSize: '12px',
    letterSpacing: '2px'
  },
  title: {
    fontSize: '30px',
    margin: '10px 0'
  },
  subtitle: {
    color: '#68766e',
    lineHeight: 1.7
  },
  adminBox: {
    background: '#f1f7f2',
    border: '1px solid #d6e6d9',
    borderRadius: '14px',
    padding: '22px',
    marginBottom: '30px'
  },
  form: {
    display: 'grid',
    gap: '15px'
  },
  label: {
    display: 'grid',
    gap: '7px',
    fontWeight: '600',
    fontSize: '14px'
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '12px',
    border: '1px solid #ccd8cf',
    borderRadius: '8px',
    fontSize: '15px',
    background: '#fff'
  },
  check: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center'
  },
  button: {
    background: '#217a50',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    padding: '13px 18px',
    fontWeight: 'bold',
    cursor: 'pointer'
  },
  message: {
    padding: '12px',
    background: '#eef6ee',
    borderRadius: '8px'
  },
  searchBox: {
    margin: '20px 0'
  },
  subheading: {
    margin: '25px 0'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '20px'
  },
  card: {
    border: '1px solid #e1e8e2',
    borderRadius: '13px',
    padding: '18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    background: '#fff'
  },
  videoIcon: {
    height: '110px',
    background: '#eaf3ec',
    borderRadius: '10px',
    display: 'grid',
    placeItems: 'center',
    color: '#217a50',
    fontSize: '35px'
  },
  tag: {
    color: '#217a50',
    fontSize: '12px',
    fontWeight: 'bold'
  },
  empty: {
    textAlign: 'center',
    padding: '35px',
    background: '#f5f8f5',
    borderRadius: '12px'
  },
  playerBox: {
    background: '#f5f8f5',
    padding: '18px',
    borderRadius: '12px',
    marginBottom: '25px'
  },
  frame: {
    width: '100%',
    aspectRatio: '16 / 9',
    border: 'none',
    borderRadius: '10px',
    background: '#111'
  },
  backButton: {
    padding: '10px',
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    color: '#217a50',
    fontWeight: 'bold'
  },
  deleteButton: {
    padding: '10px',
    border: '1px solid #c94c4c',
    color: '#c94c4c',
    background: 'white',
    borderRadius: '7px',
    cursor: 'pointer'
  }
};
