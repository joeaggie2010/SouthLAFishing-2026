import { useState, useEffect, useRef } from 'react';
import {
  Anchor, Fish, MapPin, Calendar, ListChecks, Trophy, Compass, Phone, Wind,
  AlertTriangle, Sunrise, Sunset, ChevronRight, Plus, Check, X, Crown,
  Camera, RefreshCw, Ghost, MessageCircle, BarChart3, Send, Trash2, Lock, Unlock
} from 'lucide-react';
import { supabase } from './supabase.js';

const SKUNK_THRESHOLD = 3 * 60 * 60 * 1000; // 3 hours

export default function FishingTripApp() {
  const [activeTab, setActiveTab] = useState('home');
  const [catches, setCatches] = useState([]);
  const [polls, setPolls] = useState([]);
  const [votes, setVotes] = useState([]);
  const [messages, setMessages] = useState([]);
  const [packingList, setPackingList] = useState({});
  const [showCatchForm, setShowCatchForm] = useState(false);
  const [angler, setAngler] = useState(localStorage.getItem('angler') || '');
  const [showAnglerPrompt, setShowAnglerPrompt] = useState(!localStorage.getItem('angler'));
  const [syncing, setSyncing] = useState(false);
  const [newCatchFlash, setNewCatchFlash] = useState(false);
  const [skunkDismissed, setSkunkDismissed] = useState(false);
  const [photoModal, setPhotoModal] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadPolls, setUnreadPolls] = useState(0);
  const initialLoadRef = useRef(true);
  const lastSeenMessageRef = useRef(parseInt(localStorage.getItem('lastSeenMessage') || '0'));
  const lastSeenPollRef = useRef(parseInt(localStorage.getItem('lastSeenPoll') || '0'));

  // ============ LOAD ALL DATA ============
  async function loadAll() {
    setSyncing(true);
    const [catchesRes, pollsRes, votesRes, messagesRes] = await Promise.all([
      supabase.from('catches').select('*').order('timestamp', { ascending: false }),
      supabase.from('polls').select('*').order('created_at', { ascending: false }),
      supabase.from('poll_votes').select('*'),
      supabase.from('messages').select('*').order('created_at', { ascending: true }),
    ]);
    if (!catchesRes.error) setCatches(catchesRes.data || []);
    if (!pollsRes.error) setPolls(pollsRes.data || []);
    if (!votesRes.error) setVotes(votesRes.data || []);
    if (!messagesRes.error) setMessages(messagesRes.data || []);
    setSyncing(false);
    initialLoadRef.current = false;
    setSkunkDismissed(false);
  }

  // ============ REAL-TIME SUBSCRIPTIONS ============
  useEffect(() => {
    loadAll();

    const channel = supabase.channel('falgout-all')
      // Catches
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'catches' }, (payload) => {
        setCatches(prev => {
          if (prev.find(c => c.id === payload.new.id)) return prev;
          if (payload.new.angler !== angler && !initialLoadRef.current) {
            setNewCatchFlash(true);
            setTimeout(() => setNewCatchFlash(false), 2500);
          }
          return [payload.new, ...prev];
        });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'catches' }, (payload) => {
        setCatches(prev => prev.filter(c => c.id !== payload.old.id));
      })
      // Polls
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'polls' }, (payload) => {
        setPolls(prev => prev.find(p => p.id === payload.new.id) ? prev : [payload.new, ...prev]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'polls' }, (payload) => {
        setPolls(prev => prev.map(p => p.id === payload.new.id ? payload.new : p));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'polls' }, (payload) => {
        setPolls(prev => prev.filter(p => p.id !== payload.old.id));
      })
      // Votes
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'poll_votes' }, (payload) => {
        setVotes(prev => prev.find(v => v.id === payload.new.id) ? prev : [...prev, payload.new]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'poll_votes' }, (payload) => {
        setVotes(prev => prev.map(v => v.id === payload.new.id ? payload.new : v));
      })
      // Messages
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        setMessages(prev => prev.find(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
        setMessages(prev => prev.filter(m => m.id !== payload.old.id));
      })
      .subscribe(status => setConnected(status === 'SUBSCRIBED'));

    return () => { supabase.removeChannel(channel); };
  }, [angler]);

  // ============ UNREAD BADGES ============
  useEffect(() => {
    if (activeTab === 'chat') {
      // Mark all current messages as seen
      const latestId = messages.length > 0 ? Math.max(...messages.map(m => m.id)) : 0;
      lastSeenMessageRef.current = latestId;
      localStorage.setItem('lastSeenMessage', String(latestId));
      setUnreadMessages(0);
    } else {
      const newCount = messages.filter(m => m.id > lastSeenMessageRef.current && m.author !== angler).length;
      setUnreadMessages(newCount);
    }
  }, [messages, activeTab, angler]);

  useEffect(() => {
    if (activeTab === 'polls') {
      const latestId = polls.length > 0 ? Math.max(...polls.map(p => p.id)) : 0;
      lastSeenPollRef.current = latestId;
      localStorage.setItem('lastSeenPoll', String(latestId));
      setUnreadPolls(0);
    } else {
      const newCount = polls.filter(p => p.id > lastSeenPollRef.current && p.created_by !== angler).length;
      setUnreadPolls(newCount);
    }
  }, [polls, activeTab, angler]);

  // ============ PACKING LIST (LOCAL) ============
  useEffect(() => {
    if (!angler) return;
    const stored = localStorage.getItem(`packing_${angler}`);
    if (stored) {
      try { setPackingList(JSON.parse(stored)); } catch {}
    }
  }, [angler]);

  function togglePackItem(item) {
    const updated = { ...packingList, [item]: !packingList[item] };
    setPackingList(updated);
    if (angler) localStorage.setItem(`packing_${angler}`, JSON.stringify(updated));
  }

  // ============ ACTIONS ============
  async function addCatch(catchEntry) {
    const newCatch = {
      species: catchEntry.species,
      length: catchEntry.length ? parseFloat(catchEntry.length) : null,
      location: catchEntry.location,
      lure: catchEntry.lure || null,
      notes: catchEntry.notes || null,
      photo: catchEntry.photo || null,
      angler: angler || 'Anonymous',
      timestamp: new Date().toISOString(),
    };
    const tempId = 'temp-' + Date.now();
    setCatches(prev => [{ ...newCatch, id: tempId }, ...prev]);
    setSkunkDismissed(false);
    const { data, error } = await supabase.from('catches').insert([newCatch]).select();
    if (error) {
      console.error(error);
      alert('Could not save catch. Photo may be too large.');
      setCatches(prev => prev.filter(c => c.id !== tempId));
    } else if (data && data[0]) {
      setCatches(prev => prev.map(c => c.id === tempId ? data[0] : c));
    }
  }

  async function createPoll(question, options) {
    const newPoll = {
      question,
      options,
      created_by: angler || 'Anonymous',
      closed: false,
    };
    const { error } = await supabase.from('polls').insert([newPoll]);
    if (error) { console.error(error); alert('Could not create poll.'); }
  }

  async function castVote(pollId, optionIndex) {
    const existing = votes.find(v => v.poll_id === pollId && v.voter === angler);
    if (existing) {
      const { error } = await supabase.from('poll_votes')
        .update({ option_index: optionIndex })
        .eq('id', existing.id);
      if (error) console.error(error);
    } else {
      const { error } = await supabase.from('poll_votes')
        .insert([{ poll_id: pollId, voter: angler || 'Anonymous', option_index: optionIndex }]);
      if (error) console.error(error);
    }
  }

  async function togglePollClosed(pollId, currentlyClosed) {
    const { error } = await supabase.from('polls').update({ closed: !currentlyClosed }).eq('id', pollId);
    if (error) console.error(error);
  }

  async function deletePoll(pollId) {
    if (!confirm('Delete this poll? Votes will be removed too.')) return;
    const { error } = await supabase.from('polls').delete().eq('id', pollId);
    if (error) console.error(error);
  }

  async function sendMessage(body) {
    if (!body.trim()) return;
    const newMsg = { author: angler || 'Anonymous', body: body.trim() };
    const { error } = await supabase.from('messages').insert([newMsg]);
    if (error) { console.error(error); alert('Could not send message.'); }
  }

  async function deleteMessage(id) {
    const { error } = await supabase.from('messages').delete().eq('id', id);
    if (error) console.error(error);
  }

  function saveAngler(name) {
    setAngler(name);
    localStorage.setItem('angler', name);
    setShowAnglerPrompt(false);
  }

  // ============ SKUNK ============
  function getSkunkStatus() {
    if (skunkDismissed) return null;
    const now = new Date();
    const tripStart = new Date('2026-05-13T06:00:00');
    const tripEnd = new Date('2026-05-17T00:00:00');
    if (now < tripStart || now > tripEnd) return null;
    const hour = now.getHours();
    if (hour < 6 || hour >= 19) return null;
    if (catches.length === 0) return { type: 'noFish' };
    const lastCatch = new Date(catches[0].timestamp);
    const sinceLastCatch = now - lastCatch;
    if (sinceLastCatch > SKUNK_THRESHOLD) {
      const hours = Math.floor(sinceLastCatch / (1000 * 60 * 60));
      const minutes = Math.floor((sinceLastCatch % (1000 * 60 * 60)) / (1000 * 60));
      return { type: 'silence', hours, minutes, lastAngler: catches[0].angler };
    }
    return null;
  }
  const skunk = getSkunkStatus();

  const tabs = [
    { id: 'home', label: 'Trip', icon: Anchor },
    { id: 'plan', label: 'Plan', icon: Calendar },
    { id: 'spots', label: 'Spots', icon: MapPin },
    { id: 'board', label: 'Board', icon: Trophy },
    { id: 'polls', label: 'Polls', icon: BarChart3, badge: unreadPolls },
    { id: 'chat', label: 'Chat', icon: MessageCircle, badge: unreadMessages },
    { id: 'gear', label: 'Gear', icon: ListChecks },
    { id: 'log', label: 'Log', icon: Fish },
  ];

  return (
    <div className="min-h-screen text-stone-900" style={{
      background: 'linear-gradient(180deg, #f4ead5 0%, #e8dcb8 100%)',
      fontFamily: '"Special Elite", "Courier New", monospace',
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Special+Elite&family=Yeseva+One&family=DM+Serif+Display:ital@0;1&display=swap');
        body { margin: 0; }
        .display-font { font-family: 'Yeseva One', serif; letter-spacing: -0.01em; }
        .serif-font { font-family: 'DM Serif Display', serif; }
        .mono-font { font-family: 'Special Elite', 'Courier New', monospace; }
        .paper-bg {
          background-color: #f4ead5;
          background-image:
            radial-gradient(circle at 20% 30%, rgba(139, 90, 43, 0.04) 0%, transparent 50%),
            radial-gradient(circle at 80% 70%, rgba(139, 90, 43, 0.04) 0%, transparent 50%),
            url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><filter id='n'><feTurbulence baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.4 0 0 0 0 0.3 0 0 0 0 0.15 0 0 0 0.05 0'/></filter><rect width='100' height='100' filter='url(%23n)'/></svg>");
        }
        .card-edge { box-shadow: 0 1px 0 rgba(0,0,0,0.04), 0 2px 4px rgba(101, 67, 33, 0.08), 0 4px 12px rgba(101, 67, 33, 0.06); }
        .stamp { display: inline-block; padding: 0.15rem 0.6rem; border: 2px solid currentColor; border-radius: 2px; font-family: 'Special Elite', monospace; font-size: 0.7rem; letter-spacing: 0.1em; text-transform: uppercase; transform: rotate(-1deg); opacity: 0.85; }
        .wave-divider { height: 12px; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 12' preserveAspectRatio='none'><path d='M0,6 Q10,0 20,6 T40,6' fill='none' stroke='%23476275' stroke-width='1.5' opacity='0.6'/></svg>"); background-repeat: repeat-x; background-size: 40px 12px; }
        .tab-bar { backdrop-filter: blur(10px); background: rgba(244, 234, 213, 0.92); border-top: 2px solid rgba(101, 67, 33, 0.15); }
        .tab-active { color: #c2410c; }
        .tab-active .tab-icon { transform: translateY(-2px) scale(1.1); }
        .tab-icon { transition: transform 0.2s ease; }
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        .float-anim { animation: float 3s ease-in-out infinite; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .fade-in { animation: fadeIn 0.4s ease-out forwards; }
        @keyframes flash-banner { 0% { transform: translateY(-100%); opacity: 0; } 10% { transform: translateY(0); opacity: 1; } 90% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(-100%); opacity: 0; } }
        .flash-banner { animation: flash-banner 2.5s ease-in-out forwards; }
        @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .spin-slow { animation: spin-slow 1.5s linear infinite; }
        @keyframes ghost-float { 0%, 100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
        .ghost-float { animation: ghost-float 2.5s ease-in-out infinite; }
        @keyframes pulse-badge {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }
        .pulse-badge { animation: pulse-badge 1.5s ease-in-out infinite; }
        .pin { position: relative; }
        .pin::before { content: ''; position: absolute; top: -6px; left: 50%; width: 10px; height: 10px; background: radial-gradient(circle at 30% 30%, #d97706, #92400e); border-radius: 50%; transform: translateX(-50%); box-shadow: 0 1px 2px rgba(0,0,0,0.3); z-index: 2; }
        .day-card-peak { background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-left: 4px solid #d97706; }
        .day-card-good { background: linear-gradient(135deg, #ecfccb 0%, #d9f99d 100%); border-left: 4px solid #65a30d; }
        .day-card-normal { background: linear-gradient(135deg, #fef9e7 0%, #fef3c7 100%); border-left: 4px solid #ca8a04; }
        input, textarea, select { font-family: 'Special Elite', monospace; }
        .photo-thumb { background-size: cover; background-position: center; }
        .chat-bubble-mine {
          background: linear-gradient(135deg, #d97706 0%, #b45309 100%);
          color: #fef3c7;
        }
        .chat-bubble-other {
          background: #fef3c7;
          color: #44403c;
          border: 1px solid rgba(101, 67, 33, 0.2);
        }
      `}</style>

      <div className="paper-bg min-h-screen pb-24 relative">
        {newCatchFlash && (
          <div className="fixed top-0 left-0 right-0 z-50 flash-banner pointer-events-none">
            <div className="bg-orange-700 text-amber-50 py-2 px-4 text-center mono-font text-xs tracking-widest shadow-lg">
              🎣 NEW CATCH ON THE BOARD!
            </div>
          </div>
        )}

        {skunk && <SkunkAlert skunk={skunk} onDismiss={() => setSkunkDismissed(true)} onRefresh={loadAll} />}

        {photoModal && (
          <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 fade-in" onClick={() => setPhotoModal(null)}>
            <button className="absolute top-4 right-4 text-amber-50 p-2" onClick={() => setPhotoModal(null)}>
              <X size={28} />
            </button>
            <img src={photoModal} alt="Catch" className="max-w-full max-h-full rounded-sm" />
          </div>
        )}

        {showAnglerPrompt && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 fade-in">
            <div className="bg-amber-50 max-w-sm w-full p-6 card-edge rounded-sm border-2 border-stone-700">
              <div className="text-center mb-4">
                <Fish className="inline-block text-orange-700 mb-2" size={36} />
                <h2 className="display-font text-2xl text-stone-800">Welcome Aboard</h2>
                <p className="text-sm text-stone-600 mt-1">Tag your name so the crew knows who hooked what</p>
              </div>
              <input type="text" placeholder="Your name"
                className="w-full px-3 py-2 border-2 border-stone-700 bg-amber-50 rounded-sm focus:outline-none focus:border-orange-700"
                onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value.trim()) saveAngler(e.target.value.trim()); }}
                autoFocus />
              <button className="w-full mt-3 px-4 py-2 bg-stone-800 text-amber-50 rounded-sm hover:bg-stone-700 mono-font text-sm tracking-wider"
                onClick={(e) => { const input = e.target.parentElement.querySelector('input'); if (input.value.trim()) saveAngler(input.value.trim()); }}>
                CAST OFF →
              </button>
            </div>
          </div>
        )}

        <header className="relative pt-8 pb-4 px-5 text-center overflow-hidden">
          <div className="absolute top-4 right-4 stamp text-orange-800">May 13–16</div>
          <div className="absolute top-4 left-4 stamp text-stone-700">No. 22 CC</div>
          <div className="float-anim mb-2 inline-block"><Anchor className="text-stone-700" size={32} strokeWidth={1.5} /></div>
          <h1 className="display-font text-4xl sm:text-5xl text-stone-900 leading-none mb-1">Falgout 2026</h1>
          <div className="wave-divider my-3 mx-auto max-w-xs" />
          <p className="serif-font italic text-stone-600 text-sm">"A bad day fishing beats a good day at the office"</p>
          <div className="mt-3 flex items-center justify-center gap-3 text-[10px] mono-font tracking-widest text-stone-500">
            {angler && <span>CAPT. {angler.toUpperCase()}</span>}
            <button onClick={loadAll} disabled={syncing} className="flex items-center gap-1 hover:text-orange-700 transition-colors disabled:opacity-50">
              <RefreshCw size={11} className={syncing ? 'spin-slow' : ''} />
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-green-600' : 'bg-stone-400'}`} />
              {syncing ? 'SYNCING' : connected ? 'LIVE' : 'CONNECTING'}
            </button>
          </div>
          <div className="mt-1 text-[9px] mono-font tracking-wider text-stone-400">REAL-TIME SYNC · TAP TO REFRESH</div>
        </header>

        <main className="px-4 max-w-2xl mx-auto fade-in" key={activeTab}>
          {activeTab === 'home' && <HomeTab catches={catches} angler={angler} setPhotoModal={setPhotoModal} polls={polls} messages={messages} setActiveTab={setActiveTab} />}
          {activeTab === 'plan' && <PlanTab />}
          {activeTab === 'spots' && <SpotsTab />}
          {activeTab === 'board' && <LeaderboardTab catches={catches} angler={angler} />}
          {activeTab === 'polls' && <PollsTab polls={polls} votes={votes} angler={angler} createPoll={createPoll} castVote={castVote} togglePollClosed={togglePollClosed} deletePoll={deletePoll} />}
          {activeTab === 'chat' && <ChatTab messages={messages} angler={angler} sendMessage={sendMessage} deleteMessage={deleteMessage} />}
          {activeTab === 'gear' && <GearTab packingList={packingList} togglePackItem={togglePackItem} />}
          {activeTab === 'log' && <LogTab catches={catches} addCatch={addCatch} showForm={showCatchForm} setShowForm={setShowCatchForm} angler={angler} setPhotoModal={setPhotoModal} />}
        </main>

        <nav className="tab-bar fixed bottom-0 left-0 right-0 z-40">
          <div className="max-w-2xl mx-auto flex justify-around py-2 px-1 overflow-x-auto">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              const hasBadge = tab.badge > 0;
              return (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center px-2 py-1.5 rounded-sm transition-colors flex-shrink-0 relative ${active ? 'tab-active' : 'text-stone-600'}`}>
                  <div className="relative">
                    <Icon size={20} strokeWidth={active ? 2 : 1.5} className="tab-icon" />
                    {hasBadge && (
                      <span className="absolute -top-1 -right-2 bg-orange-700 text-amber-50 text-[9px] mono-font font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1 pulse-badge">
                        {tab.badge > 9 ? '9+' : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="mono-font text-[9px] tracking-wider mt-0.5">{tab.label.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

// ============== SKUNK ALERT ==============
function SkunkAlert({ skunk, onDismiss, onRefresh }) {
  const messages = {
    noFish: ["The boat's quiet... maybe TOO quiet.", "Nobody's hooked up yet. The fish gods demand sacrifice.", "Goose eggs all around. Time to switch lures."],
    silence: [
      `${skunk.hours}h ${skunk.minutes}m since the last fish... y'all OK out there?`,
      `It's been ${skunk.hours}h since ${skunk.lastAngler} put one in the boat. Bite must've shut off.`,
      `Crew's gone radio silent for ${skunk.hours}h. Either the fish stopped or the beer started.`,
    ],
  };
  const msg = messages[skunk.type][Math.floor(Math.random() * messages[skunk.type].length)];

  return (
    <div className="fixed top-2 left-2 right-2 z-40 max-w-2xl mx-auto fade-in">
      <div className="card-edge bg-gradient-to-br from-stone-800 to-stone-900 text-amber-50 rounded-sm p-3 border-2 border-amber-700/40">
        <div className="flex items-start gap-3">
          <div className="ghost-float flex-shrink-0"><Ghost size={28} className="text-amber-200" /></div>
          <div className="flex-1 min-w-0">
            <div className="mono-font text-[10px] tracking-widest text-amber-300/70 mb-0.5">⚠ SKUNK WARNING</div>
            <div className="serif-font text-sm italic text-amber-50 leading-snug">{msg}</div>
            <div className="flex gap-2 mt-2">
              <button onClick={onRefresh} className="text-[10px] mono-font tracking-wider px-2 py-1 bg-amber-700 hover:bg-amber-600 rounded-sm">REFRESH</button>
              <button onClick={onDismiss} className="text-[10px] mono-font tracking-wider px-2 py-1 border border-amber-200/30 hover:bg-stone-700 rounded-sm">DISMISS</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

async function compressImage(file, maxWidth = 1200, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxWidth) { height = (height * maxWidth) / width; width = maxWidth; }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(blob);
        }, 'image/jpeg', quality);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ============== HOME TAB ==============
function HomeTab({ catches, angler, setPhotoModal, polls, messages, setActiveTab }) {
  const today = new Date();
  const tripStart = new Date('2026-05-13');
  const daysOut = Math.ceil((tripStart - today) / (1000 * 60 * 60 * 24));
  const totalCatches = catches.length;
  const trout = catches.filter(c => c.species?.toLowerCase().includes('trout')).length;
  const reds = catches.filter(c => c.species?.toLowerCase().includes('red')).length;
  const myCatches = angler ? catches.filter(c => c.angler === angler).length : 0;
  const recentCatch = catches[0];
  const openPolls = polls.filter(p => !p.closed).length;
  const recentMessage = messages[messages.length - 1];

  return (
    <div className="space-y-4 mt-2">
      <div className="card-edge bg-amber-50/80 rounded-sm p-5 border-2 border-stone-700 text-center">
        <Compass className="inline-block text-stone-600 mb-2 float-anim" size={28} />
        <div className="mono-font text-xs tracking-widest text-stone-500 mb-1">DAYS UNTIL CAST OFF</div>
        <div className="display-font text-6xl text-orange-800">
          {daysOut > 0 ? daysOut : daysOut === 0 ? 'TODAY' : 'FISHING'}
        </div>
        <div className="serif-font italic text-stone-600 text-sm mt-1">
          {daysOut > 0 ? `${daysOut === 1 ? 'day' : 'days'} to go` : 'Lines wet!'}
        </div>
      </div>

      <div className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
        <h3 className="display-font text-xl text-stone-800 mb-3 flex items-center gap-2"><Anchor size={18} /> The Trip</h3>
        <div className="space-y-2 text-sm">
          <Row icon="📍" label="Launch" value="Falgout Marina, Theriot, LA" />
          <Row icon="🚤" label="Boat" value="22' Center Console" />
          <Row icon="🎣" label="Targets" value="Speckled Trout & Redfish" />
          <Row icon="🌙" label="Moon" value="New Moon May 16 — peak tides" />
          <Row icon="📞" label="Marina" value={<a href="tel:9858721636" className="text-orange-800 underline">(985) 872-1636</a>} />
        </div>
      </div>

      <div className="card-edge bg-stone-800 text-amber-50 rounded-sm p-4 border-2 border-stone-700 relative">
        <div className="flex justify-between items-center mb-3">
          <div className="mono-font text-xs tracking-widest text-amber-200/70">CREW TALLY · LIVE</div>
          <div className="flex items-center gap-1 text-[10px] mono-font text-green-400">
            <span className="w-1.5 h-1.5 bg-green-400 rounded-full" /> ACTIVE
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="display-font text-3xl">{totalCatches}</div><div className="mono-font text-[10px] tracking-widest text-amber-200/70">TOTAL</div></div>
          <div><div className="display-font text-3xl">{trout}</div><div className="mono-font text-[10px] tracking-widest text-amber-200/70">TROUT</div></div>
          <div><div className="display-font text-3xl">{reds}</div><div className="mono-font text-[10px] tracking-widest text-amber-200/70">REDS</div></div>
        </div>
        {angler && (
          <div className="mt-3 pt-3 border-t border-amber-200/20 text-center">
            <div className="mono-font text-[10px] tracking-widest text-amber-200/70">YOUR HAUL</div>
            <div className="display-font text-2xl text-amber-200">{myCatches}</div>
          </div>
        )}
      </div>

      {recentCatch && (
        <div className="card-edge rounded-sm p-3 border-l-4 border-orange-700 bg-amber-100/80">
          <div className="mono-font text-[10px] tracking-widest text-orange-800 mb-1">⚡ LATEST ON THE BOARD</div>
          <div className="flex gap-3">
            {recentCatch.photo && (
              <button onClick={() => setPhotoModal(recentCatch.photo)} className="flex-shrink-0">
                <div className="photo-thumb w-16 h-16 rounded-sm border-2 border-stone-700" style={{ backgroundImage: `url(${recentCatch.photo})` }} />
              </button>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-baseline">
                <div>
                  <span className="display-font text-base text-stone-800">{recentCatch.species}</span>
                  <span className="text-xs text-stone-600 ml-2">by {recentCatch.angler}</span>
                </div>
                {recentCatch.length && (<div className="display-font text-xl text-orange-800">{recentCatch.length}"</div>)}
              </div>
              {recentCatch.location && (<div className="text-xs text-stone-600 mt-1 serif-font italic">at {recentCatch.location}</div>)}
            </div>
          </div>
        </div>
      )}

      {/* Crew activity quick-glance */}
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setActiveTab('polls')} className="card-edge bg-amber-50/80 rounded-sm p-3 border border-stone-300 text-left hover:bg-amber-100/80 transition-colors">
          <div className="flex items-center gap-2 mb-1"><BarChart3 size={14} className="text-stone-700" /><span className="mono-font text-[10px] tracking-widest text-stone-500">OPEN POLLS</span></div>
          <div className="display-font text-2xl text-stone-800">{openPolls}</div>
          <div className="text-[10px] text-stone-600 mono-font tracking-wider">tap to vote →</div>
        </button>
        <button onClick={() => setActiveTab('chat')} className="card-edge bg-amber-50/80 rounded-sm p-3 border border-stone-300 text-left hover:bg-amber-100/80 transition-colors">
          <div className="flex items-center gap-2 mb-1"><MessageCircle size={14} className="text-stone-700" /><span className="mono-font text-[10px] tracking-widest text-stone-500">CHAT</span></div>
          <div className="display-font text-2xl text-stone-800">{messages.length}</div>
          {recentMessage ? (
            <div className="text-[10px] text-stone-600 mono-font tracking-wider truncate">last: {recentMessage.author}</div>
          ) : (
            <div className="text-[10px] text-stone-600 mono-font tracking-wider">tap to chat →</div>
          )}
        </button>
      </div>

      <div className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
        <h3 className="display-font text-xl text-stone-800 mb-3 flex items-center gap-2"><Phone size={18} /> Quick Dial</h3>
        <div className="grid grid-cols-2 gap-2">
          <QuickLink href="tel:9858721636" label="Falgout Marina" sub="(985) 872-1636" />
          <QuickLink href="tel:5043652200" label="USCG NOLA" sub="Channel 16 emerg." />
          <QuickLink href="https://marine.weather.gov/MapClick.php?lat=29.247&lon=-90.66" label="Marine Forecast" sub="Cocodrie zone" external />
          <QuickLink href="https://tides4fishing.com/us/louisiana/cocodrie" label="Tide Chart" sub="Live tides" external />
        </div>
      </div>

      <div className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
        <h3 className="display-font text-xl text-stone-800 mb-3 flex items-center gap-2"><Fish size={18} /> Local Guides</h3>
        <p className="text-xs text-stone-600 mb-2 serif-font italic">For current conditions, charters, or local intel</p>
        <div className="grid grid-cols-2 gap-2">
          <QuickLink href="tel:9858564477" label="Capt. Marty LaCoste" sub="Absolute · Dularge" />
          <QuickLink href="tel:9856881715" label="Capt. Gerald Ellender" sub="Dularge area" />
          <QuickLink href="tel:9858700311" label="Capt. Joel Giroir" sub="Cajun Waters · Pickets" />
        </div>
      </div>

      <div className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
        <h3 className="display-font text-xl text-stone-800 mb-2 flex items-center gap-2"><Wind size={18} /> Weather & Sea Conditions</h3>
        <p className="text-xs text-stone-600 mb-3 serif-font italic">Check daily — forecasts update 4x/day</p>
        <div className="grid grid-cols-2 gap-2">
          <a href="https://forecast.weather.gov/MapClick.php?lat=29.247&lon=-90.66&FcstType=text" target="_blank" rel="noreferrer" className="block bg-stone-50 hover:bg-amber-100 transition-colors p-2 rounded-sm border border-stone-300">
            <div className="display-font text-sm text-stone-800">Cocodrie Land Forecast</div>
            <div className="mono-font text-[10px] text-stone-500 tracking-wider">7-day · temp · rain · wind</div>
          </a>
          <a href="https://forecast.weather.gov/product.php?site=NWS&product=CWF&issuedby=LIX" target="_blank" rel="noreferrer" className="block bg-stone-50 hover:bg-amber-100 transition-colors p-2 rounded-sm border border-stone-300">
            <div className="display-font text-sm text-stone-800">Marine Forecast</div>
            <div className="mono-font text-[10px] text-stone-500 tracking-wider">GMZ550 zone · winds · seas</div>
          </a>
          <a href="https://www.windfinder.com/forecast/cocodrie_marina" target="_blank" rel="noreferrer" className="block bg-stone-50 hover:bg-amber-100 transition-colors p-2 rounded-sm border border-stone-300">
            <div className="display-font text-sm text-stone-800">Windfinder</div>
            <div className="mono-font text-[10px] text-stone-500 tracking-wider">Hourly wind direction</div>
          </a>
          <a href="https://radar.weather.gov/?settings=v1_eyJhZ2VuZGEiOnsiaWQiOm51bGwsImNlbnRlciI6Wy05MC42NiwyOS4yNDddLCJsb2NhdGlvbiI6Wy05MC42NiwyOS4yNDddLCJ6b29tIjo3fSwiYW5pbWF0aW5nIjpmYWxzZSwiYmFzZSI6InN0YW5kYXJkIiwiYXJ0Y2MiOmZhbHNlLCJjb3VudHkiOmZhbHNlLCJjd2EiOmZhbHNlLCJyZmMiOmZhbHNlLCJzdGF0ZSI6ZmFsc2UsIm1lbnUiOnRydWUsInNob3J0RnVzZWRPbmx5IjpmYWxzZSwib3BhY2l0eSI6eyJhbGVydHMiOjAuOCwibG9jYWwiOjAuNiwibG9jYWxTdGF0aW9ucyI6MC44LCJuYXRpb25hbCI6MC42fX0%3D" target="_blank" rel="noreferrer" className="block bg-stone-50 hover:bg-amber-100 transition-colors p-2 rounded-sm border border-stone-300">
            <div className="display-font text-sm text-stone-800">Live Radar</div>
            <div className="mono-font text-[10px] text-stone-500 tracking-wider">Storm tracking</div>
          </a>
        </div>
        <div className="mt-3 pt-3 border-t border-stone-300/50 text-[10px] mono-font tracking-wider text-stone-500">
          GO/NO-GO RULES: Lightning visible → off the water immediately · Sustained &gt;20 mph → interior only · Small craft advisory → stay home or sheltered bayous
        </div>
      </div>

      <div className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
        <h3 className="display-font text-xl text-stone-800 mb-2 flex items-center gap-2"><Fish size={18} /> Regulations Cheat Sheet</h3>
        <p className="text-xs text-stone-600 mb-3 serif-font italic">LA Saltwater · per angler per day</p>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-stone-300">
              <th className="text-left py-1 mono-font tracking-wider text-stone-600">SPECIES</th>
              <th className="text-center py-1 mono-font tracking-wider text-stone-600">SLOT</th>
              <th className="text-center py-1 mono-font tracking-wider text-stone-600">LIMIT</th>
            </tr>
          </thead>
          <tbody className="text-stone-800">
            <tr className="border-b border-stone-200/50">
              <td className="py-1.5"><span className="font-bold">Speckled Trout</span><div className="text-[10px] text-stone-500 italic">only 2 over 20"</div></td>
              <td className="py-1.5 text-center">13–20"</td>
              <td className="py-1.5 text-center font-bold">15</td>
            </tr>
            <tr className="border-b border-stone-200/50">
              <td className="py-1.5"><span className="font-bold">Redfish</span><div className="text-[10px] text-stone-500 italic">only 1 over 27"</div></td>
              <td className="py-1.5 text-center">16–27"</td>
              <td className="py-1.5 text-center font-bold">5</td>
            </tr>
            <tr className="border-b border-stone-200/50">
              <td className="py-1.5"><span className="font-bold">Black Drum</span></td>
              <td className="py-1.5 text-center">16–27"</td>
              <td className="py-1.5 text-center font-bold">5</td>
            </tr>
            <tr className="border-b border-stone-200/50">
              <td className="py-1.5"><span className="font-bold">Sheepshead</span></td>
              <td className="py-1.5 text-center">15" min</td>
              <td className="py-1.5 text-center font-bold">8</td>
            </tr>
            <tr className="border-b border-stone-200/50">
              <td className="py-1.5"><span className="font-bold">Flounder</span></td>
              <td className="py-1.5 text-center">12" min</td>
              <td className="py-1.5 text-center font-bold">10</td>
            </tr>
            <tr>
              <td className="py-1.5"><span className="font-bold">Spanish Mackerel</span></td>
              <td className="py-1.5 text-center">12" min (fork)</td>
              <td className="py-1.5 text-center font-bold">15</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-3 pt-2 border-t border-stone-300/50 text-[10px] text-stone-600 leading-relaxed">
          <div className="mono-font tracking-wider mb-1">REMINDERS</div>
          <ul className="space-y-0.5">
            <li>→ LA Saltwater License required (buy at <span className="mono-font">louisianaoutdoors.com</span>)</li>
            <li>→ Federal waters (&gt;10.357 mi offshore) have different limits — Blue Point Rigs may cross this line</li>
            <li>→ Fillet rule: launching south of Hwy 90 + 2+ days = up to triple fillet limit (skin must remain for ID, bagged by species/date)</li>
            <li>→ Verify before trip — regs change annually. <a href="https://www.wlf.louisiana.gov/page/saltwater-fishing" target="_blank" rel="noreferrer" className="text-orange-800 underline">LDWF site</a></li>
          </ul>
        </div>
      </div>

      <div className="card-edge rounded-sm p-4 border-l-4 border-orange-700 bg-amber-100/80">
        <div className="flex items-start gap-2">
          <AlertTriangle className="text-orange-700 flex-shrink-0 mt-0.5" size={18} />
          <div>
            <div className="display-font text-base text-stone-800 mb-1">Before You Launch</div>
            <ul className="text-xs space-y-1 text-stone-700">
              <li>→ Buy Standard Mapping #14 Cocodrie chart</li>
              <li>→ Run Navionics offline on phone/plotter</li>
              <li>→ Call Falgout day-before AND morning-of</li>
              <li>→ VHF Ch 16 — cell service is poor south of Dulac</li>
              <li>→ Float plan filed with someone on shore</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, value }) {
  return (
    <div className="flex items-start gap-2 text-stone-700">
      <span>{icon}</span>
      <span className="mono-font text-xs tracking-wider text-stone-500 min-w-[60px]">{label.toUpperCase()}</span>
      <span className="flex-1">{value}</span>
    </div>
  );
}

function QuickLink({ href, label, sub, external }) {
  return (
    <a href={href} target={external ? '_blank' : undefined} rel="noreferrer" className="block bg-stone-50 hover:bg-amber-100 transition-colors p-2 rounded-sm border border-stone-300">
      <div className="display-font text-sm text-stone-800">{label}</div>
      <div className="mono-font text-[10px] text-stone-500 tracking-wider">{sub}</div>
    </a>
  );
}

// ============== POLLS TAB ==============
function PollsTab({ polls, votes, angler, createPoll, castVote, togglePollClosed, deletePoll }) {
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-1">
        <h2 className="display-font text-2xl text-stone-800">Crew Polls</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Where to fish, what to eat, who's buying — let the boat decide</p>
      </div>

      <button onClick={() => setShowForm(!showForm)} className="w-full card-edge bg-stone-800 text-amber-50 rounded-sm py-3 mono-font tracking-wider hover:bg-stone-700 transition-colors flex items-center justify-center gap-2">
        {showForm ? <><X size={16} /> CANCEL</> : <><Plus size={16} /> CREATE POLL</>}
      </button>

      {showForm && <PollForm onSubmit={(q, opts) => { createPoll(q, opts); setShowForm(false); }} />}

      {polls.length === 0 ? (
        <div className="text-center py-12 text-stone-500">
          <BarChart3 size={48} className="mx-auto mb-3 opacity-30" />
          <p className="serif-font italic">No polls yet...</p>
          <p className="mono-font text-xs tracking-wider mt-1">FIRST QUESTION GETS THE FLOOR</p>
        </div>
      ) : (
        polls.map(poll => (
          <PollCard key={poll.id} poll={poll} votes={votes.filter(v => v.poll_id === poll.id)} angler={angler} castVote={castVote} togglePollClosed={togglePollClosed} deletePoll={deletePoll} />
        ))
      )}
    </div>
  );
}

function PollForm({ onSubmit }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  function updateOption(i, val) {
    const next = [...options]; next[i] = val; setOptions(next);
  }
  function addOption() {
    if (options.length < 6) setOptions([...options, '']);
  }
  function removeOption(i) {
    if (options.length > 2) setOptions(options.filter((_, j) => j !== i));
  }
  function submit() {
    const cleanOpts = options.map(o => o.trim()).filter(Boolean);
    if (!question.trim() || cleanOpts.length < 2) {
      alert('Need a question and at least 2 options.');
      return;
    }
    onSubmit(question.trim(), cleanOpts);
    setQuestion(''); setOptions(['', '']);
  }

  return (
    <div className="card-edge bg-amber-100/80 rounded-sm p-4 border-2 border-stone-700 fade-in">
      <div className="display-font text-lg text-stone-800 mb-3">📋 New Poll</div>
      <div className="space-y-2.5 text-sm">
        <div>
          <div className="mono-font text-[10px] tracking-widest text-stone-600 mb-0.5">QUESTION</div>
          <input type="text" value={question} onChange={e => setQuestion(e.target.value)} placeholder="Pelto or Mechant tomorrow?" className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm" />
        </div>
        <div>
          <div className="mono-font text-[10px] tracking-widest text-stone-600 mb-1">OPTIONS</div>
          <div className="space-y-1.5">
            {options.map((opt, i) => (
              <div key={i} className="flex gap-1">
                <input type="text" value={opt} onChange={e => updateOption(i, e.target.value)} placeholder={`Option ${i + 1}`} className="flex-1 px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm" />
                {options.length > 2 && (
                  <button onClick={() => removeOption(i)} className="px-2 bg-stone-200 border-2 border-stone-700 rounded-sm hover:bg-stone-300">
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {options.length < 6 && (
            <button onClick={addOption} className="mt-1.5 text-xs mono-font tracking-wider text-orange-800 hover:underline">+ ADD OPTION</button>
          )}
        </div>
        <button onClick={submit} className="w-full mt-2 px-4 py-2 bg-orange-800 text-amber-50 rounded-sm hover:bg-orange-700 mono-font text-sm tracking-wider">📋 POST POLL</button>
      </div>
    </div>
  );
}

function PollCard({ poll, votes, angler, castVote, togglePollClosed, deletePoll }) {
  const myVote = votes.find(v => v.voter === angler);
  const totalVotes = votes.length;
  const counts = poll.options.map((_, i) => votes.filter(v => v.option_index === i).length);
  const isOwner = poll.created_by === angler;
  const isClosed = poll.closed;
  const date = new Date(poll.created_at);

  return (
    <div className={`card-edge rounded-sm p-4 border-l-4 fade-in ${isClosed ? 'border-stone-400 bg-stone-50/80' : 'border-orange-700 bg-amber-50/80'}`}>
      <div className="flex items-start justify-between mb-2 gap-2">
        <div className="flex-1">
          <div className="display-font text-base text-stone-800 leading-tight">{poll.question}</div>
          <div className="mono-font text-[10px] tracking-widest text-stone-500 mt-0.5">
            {poll.created_by.toUpperCase()} · {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {totalVotes} vote{totalVotes !== 1 ? 's' : ''}
            {isClosed && <span className="ml-1 text-stone-600"> · CLOSED</span>}
          </div>
        </div>
        {isOwner && (
          <div className="flex gap-1 flex-shrink-0">
            <button onClick={() => togglePollClosed(poll.id, isClosed)} className="p-1 hover:bg-stone-200 rounded-sm" title={isClosed ? 'Reopen' : 'Close'}>
              {isClosed ? <Unlock size={14} /> : <Lock size={14} />}
            </button>
            <button onClick={() => deletePoll(poll.id)} className="p-1 hover:bg-red-100 rounded-sm" title="Delete">
              <Trash2 size={14} className="text-red-700" />
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt, i) => {
          const count = counts[i];
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isMyChoice = myVote?.option_index === i;
          const isWinning = totalVotes > 0 && count === Math.max(...counts) && count > 0;

          return (
            <button
              key={i}
              onClick={() => !isClosed && castVote(poll.id, i)}
              disabled={isClosed}
              className={`w-full text-left rounded-sm border-2 p-2 transition-colors relative overflow-hidden ${
                isMyChoice ? 'border-orange-700' : 'border-stone-300'
              } ${isClosed ? 'cursor-default' : 'hover:border-stone-700 cursor-pointer'}`}
            >
              {/* Progress bar background */}
              <div
                className={`absolute inset-0 transition-all duration-500 ${isWinning ? 'bg-amber-200/70' : 'bg-stone-200/50'}`}
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${isMyChoice ? 'border-orange-700 bg-orange-700' : 'border-stone-400'}`}>
                    {isMyChoice && <Check size={10} className="text-amber-50" strokeWidth={3} />}
                  </div>
                  <span className="text-sm text-stone-800">{opt}</span>
                </div>
                <div className="flex items-center gap-2 mono-font text-xs">
                  <span className="text-stone-600">{count}</span>
                  <span className="display-font text-stone-800">{pct}%</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Voter list */}
      {totalVotes > 0 && (
        <div className="mt-2 pt-2 border-t border-stone-300/50">
          <div className="mono-font text-[9px] tracking-widest text-stone-500 mb-1">WHO VOTED</div>
          <div className="flex flex-wrap gap-1">
            {poll.options.map((opt, i) => {
              const voters = votes.filter(v => v.option_index === i);
              if (voters.length === 0) return null;
              return voters.map(v => (
                <span key={v.id} className="text-[10px] bg-stone-100 border border-stone-300 rounded-sm px-1.5 py-0.5 mono-font">
                  <span className="text-stone-700">{v.voter}</span>
                  <span className="text-stone-500"> · {opt.length > 10 ? opt.slice(0, 10) + '…' : opt}</span>
                </span>
              ));
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ============== CHAT TAB ==============
function ChatTab({ messages, angler, sendMessage, deleteMessage }) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  function handleSend() {
    if (!draft.trim()) return;
    sendMessage(draft);
    setDraft('');
  }

  function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="mt-2 flex flex-col" style={{ height: 'calc(100vh - 220px)', minHeight: '400px' }}>
      <div className="text-center mb-2">
        <h2 className="display-font text-2xl text-stone-800">Crew Chat</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Group chat for the whole boat</p>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto card-edge bg-amber-50/40 rounded-sm border border-stone-300 p-3 space-y-2">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-stone-500">
            <MessageCircle size={48} className="mx-auto mb-3 opacity-30" />
            <p className="serif-font italic">No messages yet...</p>
            <p className="mono-font text-xs tracking-wider mt-1">SEND THE FIRST ONE</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const prev = messages[i - 1];
            const showAuthor = !prev || prev.author !== msg.author || (new Date(msg.created_at) - new Date(prev.created_at)) > 5 * 60 * 1000;
            const isMe = msg.author === angler;
            return <MessageBubble key={msg.id} msg={msg} isMe={isMe} showAuthor={showAuthor} onDelete={isMe ? () => deleteMessage(msg.id) : null} />;
          })
        )}
      </div>

      <div className="mt-2 flex gap-2 items-end">
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Type a message..."
          rows="1"
          className="flex-1 px-3 py-2 border-2 border-stone-700 bg-amber-50 rounded-sm resize-none text-sm focus:outline-none focus:border-orange-700"
          style={{ minHeight: '40px', maxHeight: '120px' }}
        />
        <button
          onClick={handleSend}
          disabled={!draft.trim()}
          className="px-4 py-2 bg-orange-800 text-amber-50 rounded-sm hover:bg-orange-700 disabled:opacity-40 transition-colors"
          style={{ minHeight: '40px' }}
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}

function MessageBubble({ msg, isMe, showAuthor, onDelete }) {
  const time = new Date(msg.created_at);
  const [showDelete, setShowDelete] = useState(false);

  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} fade-in`}>
      <div className={`max-w-[80%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
        {showAuthor && (
          <div className={`mono-font text-[9px] tracking-widest text-stone-500 mb-0.5 ${isMe ? 'text-right' : 'text-left'} px-1`}>
            {msg.author.toUpperCase()} · {time.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </div>
        )}
        <div
          onClick={() => isMe && setShowDelete(!showDelete)}
          className={`px-3 py-1.5 rounded-2xl text-sm leading-snug ${isMe ? 'chat-bubble-mine rounded-br-sm' : 'chat-bubble-other rounded-bl-sm'} ${isMe ? 'cursor-pointer' : ''}`}
        >
          <div className="whitespace-pre-wrap break-words">{msg.body}</div>
        </div>
        {showDelete && isMe && onDelete && (
          <button
            onClick={() => { onDelete(); setShowDelete(false); }}
            className="mt-1 text-[10px] mono-font tracking-wider text-red-700 hover:underline px-1"
          >
            <Trash2 size={10} className="inline mr-1" /> DELETE
          </button>
        )}
      </div>
    </div>
  );
}

// ============== LEADERBOARD TAB ==============
function LeaderboardTab({ catches, angler }) {
  const [view, setView] = useState('overall');
  const anglerStats = {};
  catches.forEach(c => {
    const name = c.angler || 'Anonymous';
    if (!anglerStats[name]) {
      anglerStats[name] = { name, total: 0, trout: 0, reds: 0, other: 0, biggest: { length: 0, species: '', date: '' }, byDay: {} };
    }
    anglerStats[name].total++;
    const sp = c.species || 'Other';
    if (sp.toLowerCase().includes('trout')) anglerStats[name].trout++;
    else if (sp.toLowerCase().includes('red')) anglerStats[name].reds++;
    else anglerStats[name].other++;
    const len = parseFloat(c.length) || 0;
    if (len > anglerStats[name].biggest.length) anglerStats[name].biggest = { length: len, species: sp, date: c.timestamp };
    const dayKey = new Date(c.timestamp).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    anglerStats[name].byDay[dayKey] = (anglerStats[name].byDay[dayKey] || 0) + 1;
  });
  const rankedAnglers = Object.values(anglerStats).sort((a, b) => b.total - a.total);

  const dayStats = {};
  catches.forEach(c => {
    const dayKey = new Date(c.timestamp).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    if (!dayStats[dayKey]) dayStats[dayKey] = { day: dayKey, total: 0, trout: 0, reds: 0, byAngler: {}, biggest: { length: 0 }, timestamp: c.timestamp };
    dayStats[dayKey].total++;
    if (c.species?.toLowerCase().includes('trout')) dayStats[dayKey].trout++;
    else if (c.species?.toLowerCase().includes('red')) dayStats[dayKey].reds++;
    dayStats[dayKey].byAngler[c.angler] = (dayStats[dayKey].byAngler[c.angler] || 0) + 1;
    const len = parseFloat(c.length) || 0;
    if (len > dayStats[dayKey].biggest.length) dayStats[dayKey].biggest = { length: len, species: c.species, angler: c.angler };
  });
  const rankedDays = Object.values(dayStats).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const biggestFish = [...catches].filter(c => parseFloat(c.length) > 0).sort((a, b) => parseFloat(b.length) - parseFloat(a.length)).slice(0, 5);

  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-2">
        <h2 className="display-font text-2xl text-stone-800">Leaderboard</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Updates instantly via real-time sync</p>
      </div>

      <div className="flex gap-1 card-edge rounded-sm p-1 bg-amber-100/60 border border-stone-300">
        {[{ id: 'overall', label: 'Anglers' }, { id: 'days', label: 'By Day' }, { id: 'biggest', label: 'Biggest' }].map(v => (
          <button key={v.id} onClick={() => setView(v.id)} className={`flex-1 py-2 mono-font text-xs tracking-wider rounded-sm transition-colors ${view === v.id ? 'bg-stone-800 text-amber-50' : 'text-stone-600 hover:bg-amber-50'}`}>
            {v.label.toUpperCase()}
          </button>
        ))}
      </div>

      {catches.length === 0 ? <EmptyState /> : (
        <>
          {view === 'overall' && <AnglerRanking rankedAnglers={rankedAnglers} currentAngler={angler} />}
          {view === 'days' && <DayBreakdown rankedDays={rankedDays} />}
          {view === 'biggest' && <BiggestFish biggestFish={biggestFish} />}
        </>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-12 text-stone-500">
      <Trophy size={48} className="mx-auto mb-3 opacity-30" />
      <p className="serif-font italic">No catches logged yet...</p>
      <p className="mono-font text-xs tracking-wider mt-1">FIRST FISH TAKES THE CROWN</p>
    </div>
  );
}

function AnglerRanking({ rankedAnglers, currentAngler }) {
  return (
    <div className="space-y-2">
      {rankedAnglers.map((a, i) => {
        const isMe = a.name === currentAngler;
        const isLeader = i === 0;
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
        return (
          <div key={a.name} className={`card-edge rounded-sm p-3 border-l-4 fade-in ${isLeader ? 'border-yellow-600 bg-gradient-to-br from-yellow-50 to-amber-100' : isMe ? 'border-orange-700 bg-amber-100/80' : 'border-stone-400 bg-amber-50/80'}`}>
            <div className="flex items-center gap-3 mb-2">
              <div className="text-2xl flex-shrink-0 w-8 text-center">{medal || <span className="display-font text-xl text-stone-400">#{i + 1}</span>}</div>
              <div className="flex-1">
                <div className="display-font text-lg text-stone-800 leading-tight flex items-center gap-2">
                  {a.name}
                  {isMe && <span className="stamp text-orange-700 text-[8px]">YOU</span>}
                  {isLeader && <Crown size={14} className="text-yellow-600" />}
                </div>
                <div className="mono-font text-[10px] tracking-wider text-stone-500">
                  {a.biggest.length > 0 && `BIG FISH: ${a.biggest.length}" ${a.biggest.species}`}
                </div>
              </div>
              <div className="text-right">
                <div className="display-font text-3xl text-orange-800 leading-none">{a.total}</div>
                <div className="mono-font text-[9px] tracking-wider text-stone-500">FISH</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-300/50">
              <div className="text-center"><div className="display-font text-base text-cyan-800">{a.trout}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">🐟 TROUT</div></div>
              <div className="text-center"><div className="display-font text-base text-red-700">{a.reds}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">🔴 REDS</div></div>
              <div className="text-center"><div className="display-font text-base text-stone-700">{a.other}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">🎣 OTHER</div></div>
            </div>
            {Object.keys(a.byDay).length > 0 && (
              <div className="mt-2 pt-2 border-t border-stone-300/50">
                <div className="mono-font text-[9px] tracking-wider text-stone-500 mb-1">BY DAY</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(a.byDay).map(([day, count]) => (
                    <span key={day} className="text-[10px] bg-stone-100 border border-stone-300 rounded-sm px-1.5 py-0.5 mono-font">
                      <span className="text-stone-500">{day}</span> <span className="text-stone-800 font-bold">{count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DayBreakdown({ rankedDays }) {
  return (
    <div className="space-y-2">
      {rankedDays.map((d) => {
        const topAngler = Object.entries(d.byAngler).sort((a, b) => b[1] - a[1])[0];
        return (
          <div key={d.day} className="card-edge bg-amber-50/80 rounded-sm p-3 border-l-4 border-stone-700 fade-in">
            <div className="flex justify-between items-start mb-2">
              <div>
                <div className="display-font text-lg text-stone-800">{d.day}</div>
                {topAngler && <div className="mono-font text-[10px] tracking-wider text-orange-800">👑 MVP: {topAngler[0]} ({topAngler[1]})</div>}
              </div>
              <div className="text-right">
                <div className="display-font text-2xl text-orange-800">{d.total}</div>
                <div className="mono-font text-[9px] tracking-wider text-stone-500">FISH</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-300/50">
              <div className="text-center"><div className="display-font text-sm text-cyan-800">{d.trout}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">TROUT</div></div>
              <div className="text-center"><div className="display-font text-sm text-red-700">{d.reds}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">REDS</div></div>
              <div className="text-center"><div className="display-font text-sm text-stone-700">{d.biggest.length || '—'}{d.biggest.length ? '"' : ''}</div><div className="mono-font text-[9px] tracking-wider text-stone-500">BIG FISH</div></div>
            </div>
            <div className="mt-2 pt-2 border-t border-stone-300/50">
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(d.byAngler).sort((a,b) => b[1]-a[1]).map(([name, count]) => (
                  <span key={name} className="text-[10px] bg-stone-100 border border-stone-300 rounded-sm px-1.5 py-0.5 mono-font">
                    <span className="text-stone-700">{name}</span> <span className="text-orange-800 font-bold">{count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BiggestFish({ biggestFish }) {
  if (biggestFish.length === 0) return <EmptyState />;
  return (
    <div className="space-y-2">
      <div className="text-center mb-2"><p className="serif-font italic text-xs text-stone-600">Top 5 by length</p></div>
      {biggestFish.map((c, i) => {
        const isRed = c.species?.toLowerCase().includes('red');
        const isTrout = c.species?.toLowerCase().includes('trout');
        return (
          <div key={c.id} className={`card-edge rounded-sm p-3 fade-in border-l-4 ${i === 0 ? 'border-yellow-600 bg-gradient-to-br from-yellow-50 to-amber-100' : isRed ? 'border-red-700 bg-red-50/60' : isTrout ? 'border-cyan-800 bg-cyan-50/60' : 'border-stone-400 bg-amber-50/80'}`}>
            <div className="flex items-center gap-3">
              <div className="display-font text-3xl text-stone-400 w-10 text-center">{i === 0 ? '👑' : `#${i + 1}`}</div>
              <div className="flex-1">
                <div className="display-font text-lg text-stone-800 leading-tight">{c.species}</div>
                <div className="text-xs text-stone-600">
                  {c.angler} · {new Date(c.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {c.location && <span> · {c.location}</span>}
                </div>
              </div>
              <div className="text-right">
                <div className="display-font text-3xl text-orange-800 leading-none">{c.length}</div>
                <div className="mono-font text-[10px] tracking-wider text-stone-500">INCHES</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============== PLAN TAB ==============
function PlanTab() {
  const days = [
    { date: 'WED · MAY 13', label: 'FEEL-IT-OUT DAY', coef: 78, solunar: 'High', tier: 'normal', sunrise: '6:11 AM', sunset: '7:47 PM',
      tide: 'High 10:07 AM (1.0\') → Low 7:32 PM (0.2\')', strategy: 'Stay close. Learn the boat in unfamiliar water.',
      spot: 'Lake Mechant (north end) or Bayou Raccourci', backup: 'Lake De Cade, Goose Bay',
      timeline: [['5:00 AM', 'Bait up at Falgout. Live shrimp + ice.'], ['5:45 AM', 'Cast off. Easy run south down Bayou Dularge.'], ['6:30 AM', 'Topwater on shallow shell — bone Skitter Walk.'], ['8:30 AM', 'Switch to popping cork + live shrimp, or Matrix Shad (green hornet/tiger bait).'], ['11:00 AM-3:00 PM', 'Drift the deeper holes (4-6 ft) on falling tide.'], ['3:00 PM', 'Watch radar. Storms typically pop 2-5 PM.'], ['5:00 PM', 'Back at dock by 5 to be safe.']]
    },
    { date: 'THU · MAY 14', label: 'BUILD DAY', coef: 88, solunar: 'High', tier: 'good', sunrise: '6:10 AM', sunset: '7:47 PM',
      tide: 'High 9:20 AM (1.1\') → Low 8:05 PM (-0.1\')', strategy: 'Step out further. Pelto run if wind under 12 mph.',
      spot: 'Lake Pelto via HNC', backup: 'Mechant if windy',
      timeline: [['5:00 AM', 'Bait up. Extra ice for longer day.'], ['5:30 AM', 'Cast off. Run via HNC south.'], ['6:30 AM', 'First light over Pelto shell pads. Topwater.'], ['8:00 AM', 'High tide ~9:20 AM. Be on a productive reef.'], ['9:30 AM-2:00 PM', 'Falling tide bite. Watch for diving birds.'], ['2:00 PM', 'Decision point: another hour or head home?'], ['4:30 PM', 'Back at dock. Clean fish.']]
    },
    { date: 'FRI · MAY 15', label: 'PEAK DAY', coef: 95, solunar: 'V. HIGH', tier: 'peak', sunrise: '6:10 AM', sunset: '7:48 PM',
      tide: 'High 9:21 AM (1.2\') → Low 8:48 PM (-0.2\')', strategy: 'Best fishing conditions of the year-class. Make this your big day.',
      spot: 'Pelto reefs (calm) OR N. Mechant + Bayou Raccourci (windy)', backup: 'Sister Lake, Lake De Cade',
      timeline: [['4:30 AM', 'Pre-dawn. Check marine forecast.'], ['5:00 AM', 'Bait up. Top off fuel.'], ['5:30 AM', 'Cast off in dark.'], ['6:10 AM', 'Sunrise topwater bite. Bone Spook or She Pup.'], ['7:30 AM-12:00 PM', 'Plastics + live shrimp. Move every 30 min.'], ['12:30-5:00 PM', 'Falling tide is firing. Stay on it.'], ['5:30 PM', 'Run home before light fades.']]
    },
    { date: 'SAT · MAY 16', label: 'NEW MOON FINALE', coef: 98, solunar: 'V. HIGH', tier: 'peak', sunrise: '6:09 AM', sunset: '7:48 PM',
      tide: 'High 9:59 AM (1.3\') → Low 9:41 PM (-0.3\')', strategy: 'New moon = strongest tides of trip. Fish whatever the wind allows.',
      spot: 'Pelto/Mechant reefs', backup: 'Bayou Raccourci, Goose Bay, Lake De Cade',
      timeline: [['4:30 AM', 'Final morning. Make it count.'], ['5:00 AM', 'Bait + fuel + ice.'], ['5:30 AM', 'Cast off. Confirm plan with Falgout dock guys morning of.'], ['6:10 AM', 'First light topwater on shallow shell wherever you launch toward.'], ['8:00 AM-12:00 PM', 'Move to reef structure as sun climbs. Pelto/Mechant if calm.'], ['12:00-4:00 PM', 'Strongest falling tide of trip. Fish the drains, points, reef edges.'], ['5:30 PM', 'Head in. Pack up boat.']]
    },
  ];

  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-2"><h2 className="display-font text-2xl text-stone-800">Game Plan</h2><div className="wave-divider mx-auto max-w-[120px] mt-1" /></div>
      {days.map((day, i) => <DayCard key={i} day={day} />)}
      <div className="card-edge bg-amber-50/80 rounded-sm p-3 border border-stone-300 text-xs">
        <div className="display-font text-base text-stone-800 mb-2 flex items-center gap-2"><Wind size={14} /> Wind Decisions</div>
        <div className="space-y-1 text-stone-600">
          <div><span className="mono-font tracking-wider">{`< 15 MPH:`}</span> All spots in play</div>
          <div><span className="mono-font tracking-wider">15–20 MPH:</span> Skip Pelto. Mechant or Sister.</div>
          <div><span className="mono-font tracking-wider">{`> 20 MPH:`}</span> Stay close — Sister Lake, Bayou Dularge shorelines, interior marsh</div>
          <div className="text-orange-800 mt-2"><span className="mono-font tracking-wider">⚡ LIGHTNING:</span> Off the water immediately.</div>
        </div>
      </div>
    </div>
  );
}

function DayCard({ day }) {
  const [open, setOpen] = useState(false);
  const tierClass = day.tier === 'peak' ? 'day-card-peak' : day.tier === 'good' ? 'day-card-good' : 'day-card-normal';
  return (
    <div className={`card-edge rounded-sm overflow-hidden ${tierClass}`}>
      <button onClick={() => setOpen(!open)} className="w-full p-4 text-left">
        <div className="flex items-center justify-between">
          <div>
            <div className="mono-font text-xs tracking-widest text-stone-600">{day.date}</div>
            <div className="display-font text-xl text-stone-800">{day.label}</div>
          </div>
          <div className="text-right">
            <div className="display-font text-2xl text-stone-800">{day.coef}</div>
            <div className="mono-font text-[10px] tracking-wider text-stone-500">COEF · {day.solunar}</div>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-3 text-xs text-stone-600">
          <span className="flex items-center gap-1"><Sunrise size={12} /> {day.sunrise}</span>
          <span className="flex items-center gap-1"><Sunset size={12} /> {day.sunset}</span>
          <ChevronRight size={14} className={`ml-auto transition-transform ${open ? 'rotate-90' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 fade-in">
          <div className="bg-stone-900/5 rounded-sm p-2 border-l-2 border-stone-700">
            <div className="mono-font text-[10px] tracking-widest text-stone-500">TIDE</div>
            <div className="text-xs text-stone-700 mt-0.5">{day.tide}</div>
          </div>
          <div className="text-sm">
            <div className="mono-font text-[10px] tracking-widest text-stone-500 mb-1">STRATEGY</div>
            <div className="serif-font italic text-stone-800">{day.strategy}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><div className="mono-font text-[10px] tracking-widest text-stone-500">PRIMARY</div><div className="text-stone-800">{day.spot}</div></div>
            <div><div className="mono-font text-[10px] tracking-widest text-stone-500">BACKUP</div><div className="text-stone-800">{day.backup}</div></div>
          </div>
          <div className="border-t border-stone-300/50 pt-2">
            <div className="mono-font text-[10px] tracking-widest text-stone-500 mb-2">TIMELINE</div>
            <div className="space-y-1.5 text-xs">
              {day.timeline.map(([time, action], i) => (
                <div key={i} className="flex gap-2">
                  <span className="mono-font tracking-wider text-orange-800 min-w-[80px]">{time}</span>
                  <span className="text-stone-700 flex-1">{action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============== SPOTS TAB ==============
function SpotsTab() {
  const spots = [
    { name: 'Falgout Marina', sub: 'Home Base', lat: 29.4131, lng: -90.7834, run: 'Launch', target: 'Bait + Fuel', wind: 'All conditions', notes: 'Open 5 AM-8 PM. Call ahead for shrimp.', tier: 'home' },
    { name: 'Lake Mechant — North End', sub: 'Honey Hole (Capt. Ellender)', lat: 29.3100, lng: -90.9534, run: '10-15 min S', target: 'Reds + Trout', wind: 'Good in moderate wind', notes: 'Whole north end holds reds & trout. Both sides of Bayou Raccourci, between Goose Bay and Bayou Raccourci. Fish along the banks.', tier: 'primary' },
    { name: 'Bayou Raccourci', sub: 'Tributary into N. Mechant', lat: 29.345, lng: -90.928, run: '~10 min S', target: 'Trout, Reds, Flounder', wind: 'Sheltered — good in wind', notes: '15-25 ft deep channel. Anchor on shallow points, throw bait into deeper water. Tsunami swimbaits or double rigs under cork. North end on incoming tide, south end on falling.', tier: 'primary' },
    { name: 'Goose Bay', sub: 'Mouth at Lake Mechant', lat: 29.32, lng: -90.92, run: '~10 min S', target: 'Reds (gold spoon)', wind: 'Sheltered', notes: 'Fish main points at the mouth, then work entire shoreline with gold spoon. West side canal has 18-ft hole — bull reds & drum stack there. Cracked crab on bottom.', tier: 'primary' },
    { name: 'Sister Lake', sub: 'Caillou Lake', lat: 29.2347, lng: -90.9200, run: '15-20 min S', target: 'Trout + Reds', wind: 'OK in 10-15 mph', notes: 'Extreme north side holds both trout and reds. Shell reefs marked by white PVC poles. Drift with cork or tight-line.', tier: 'primary' },
    { name: 'Grand Pass', sub: 'Bulls + Drum (Capt. LaCoste)', lat: 29.27, lng: -90.93, run: '~15 min S', target: 'Bull Reds, Bull Drum', wind: 'Sheltered enough', notes: 'Connects Lake Mechant to Sister Lake — drops to 30-50 ft. Cracked crab on bottom. Drum on falling tide (water from Mechant→Sister), bull reds on rising. Capt. LaCoste has caught drum to 45 lb, reds to 40 lb here.', tier: 'primary' },
    { name: 'Lake De Cade', sub: 'Local Productive Water', lat: 29.36, lng: -90.81, run: '~15-20 min', target: 'Reds + Trout', wind: 'Sheltered interior', notes: 'Productive year-round, especially fall through spring. Fish flats in front of cuts on falling tide where dirty/clear water meet. Matrix Shad in green hornet/tiger bait. Bayou De Cade also holds reds at S-curves and washouts.', tier: 'primary' },
    { name: 'Lake Pelto', sub: 'The Premier', lat: 29.0787, lng: -90.7628, run: '30-40 min S via HNC', target: 'Trout', wind: 'Calm only · <15 mph SE', notes: 'Shell pads, watch for slicks/birds. Capt. Tommy Pellegrin\'s go-to.', tier: 'primary' },
    { name: 'Caillou Boca', sub: 'The Pass', lat: 29.07, lng: -90.87, run: '35-45 min S', target: 'Trout', wind: 'Calm only · open water', notes: 'Pass between bay and Gulf. Trout stack on tide changes. Verify route w/ marina.', tier: 'advanced' },
    { name: 'Timbalier Island', sub: 'Trophy Hunt', lat: 29.0698, lng: -90.4963, run: '40-50 min SE', target: 'Quality Trout', wind: 'Calm only · open Gulf', notes: 'Beachfront. Big fish, big risk. Verify route w/ marina.', tier: 'advanced' },
    { name: 'The Pickets', sub: 'CCA Artificial Reef · SS Block 26', lat: 29.1093, lng: -91.0581, run: '~25-30 nm W via Caillou Bay', target: 'Trout (PRIME May)', wind: 'CALM ONLY — open Gulf', notes: '$1.2M artificial reef built 2020. Capt. Bill Lake: 1,800 trout in 3 weeks. ~10 ft depth, 3-ft reef relief. Tandem-rigged plastics 1/4 oz (Cajun pepper / chicken-on-chain Bayou Chubs). Drift first, anchor when you find fish. Incoming tide preferred. NEED CALM SEAS — open Gulf w/ no protection. Hire a guide for first trip.', tier: 'advanced' },
    { name: 'Mardi Gras Rig', sub: 'Ship Shoal Block 27', lat: 29.10, lng: -91.10, run: '~25-30 nm W (near Pickets)', target: 'Trout', wind: 'CALM ONLY — open Gulf', notes: '6-9 ft depth. Capt. Bill Lake reports 500-600 trout in a day in May. Plastics OR live croakers/shrimp. Multiple companion platforms in area — fish them all. ~2-3 mi west of Pickets. Same calm-water, hire-a-guide caveat.', tier: 'advanced' },
    { name: 'Blue Point Rigs', sub: 'Furthest west · 35-40 nm', lat: 29.0933, lng: -91.2832, run: '~35-40 nm W', target: 'Trout, Lemonfish', wind: 'CALM ONLY — open Gulf', notes: '~7.6 mi SW of Mardi Gras. Approaching federal water line (~10.357 mi from shore). Different creel limits in fed waters. Long open-water run — only attempt with calm forecast and ideally a guide.', tier: 'advanced' },
  ];

  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-2">
        <h2 className="display-font text-2xl text-stone-800">The Spots</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Tap any spot to open in Maps</p>
      </div>
      {spots.map((spot, i) => <SpotCard key={i} spot={spot} />)}
      <div className="card-edge bg-amber-100/60 rounded-sm p-3 border-l-4 border-orange-700 text-xs">
        <div className="display-font text-sm text-stone-800 mb-1">⚓ Routing Reminder</div>
        <p className="text-stone-700 leading-relaxed">
          Stick to <span className="font-bold">Mechant, Sister, and HNC route to Pelto</span> for this trip. Save back-marsh shortcuts and Caillou Boca / Timbalier for after a guided trip.
        </p>
      </div>
    </div>
  );
}

function SpotCard({ spot }) {
  const tierStyles = {
    home: { bg: 'bg-orange-100/80', accent: 'border-orange-700', stamp: 'text-orange-800' },
    primary: { bg: 'bg-amber-50/80', accent: 'border-stone-700', stamp: 'text-stone-700' },
    backup: { bg: 'bg-amber-50/60', accent: 'border-stone-500', stamp: 'text-stone-600' },
    advanced: { bg: 'bg-stone-100/60', accent: 'border-stone-400', stamp: 'text-stone-500' },
  };
  const style = tierStyles[spot.tier];
  const mapsUrl = `https://www.google.com/maps?q=${spot.lat},${spot.lng}`;
  return (
    <a href={mapsUrl} target="_blank" rel="noreferrer" className={`card-edge ${style.bg} rounded-sm p-3 border-l-4 ${style.accent} block hover:translate-x-1 transition-transform`}>
      <div className="flex justify-between items-start mb-2">
        <div>
          <div className="display-font text-lg text-stone-800 leading-tight">{spot.name}</div>
          <div className="serif-font italic text-xs text-stone-600">{spot.sub}</div>
        </div>
        <span className={`stamp ${style.stamp}`}>{spot.run}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mb-2">
        <div><span className="mono-font text-[9px] tracking-widest text-stone-500">TARGET · </span><span className="text-stone-800">{spot.target}</span></div>
        <div><span className="mono-font text-[9px] tracking-widest text-stone-500">WIND · </span><span className="text-stone-800">{spot.wind}</span></div>
      </div>
      <div className="text-xs text-stone-600 italic border-t border-stone-300/50 pt-2">{spot.notes}</div>
      <div className="mono-font text-[10px] tracking-wider text-stone-500 mt-1.5">{spot.lat.toFixed(4)}°, {spot.lng.toFixed(4)}°</div>
    </a>
  );
}

// ============== GEAR TAB ==============
function GearTab({ packingList, togglePackItem }) {
  const sections = [
    { title: 'Rods, Reels, Line', items: ['7\' med spinning rod (trout)', '7\' med-heavy rod (reds)', '3000-4000 size spinning reel', '10-15 lb braid mainline', '20-25 lb fluoro leader'] },
    { title: 'Lures (proven local picks)', items: ['Matrix Shad — Tiger Bait, Lemonhead', 'Berkley Paddlin\' PowerStinger', 'DOA Shrimp — Glow / Avocado', 'Topwater — Skitter Walk Bone', 'Topwater — Spook Jr', 'Gold spoon (1/4 + 1/2 oz)', '1/4 oz screw-lock jigheads'] },
    { title: 'Terminal Tackle', items: ['Popping corks (Cajun Thunder)', 'Circle hooks 2/0-4/0', 'Pliers + dehookers + line cutters', 'Landing net (30"+ hoop)', 'Tackle bag organized'] },
    { title: 'Boat Safety (USCG)', items: ['Life jackets — 1 per person', 'Throwable Type IV', 'Fire extinguisher', 'Flares (3 day / 3 night)', 'Whistle / horn', 'Anchor + 100 ft line', 'VHF radio (Ch 16)', 'Boat plug installed (!)', 'First aid kit'] },
    { title: 'Navigation', items: ['Chartplotter w/ Navionics', 'Phone — Google Maps offline', 'Standard Mapping #14 paper backup', 'Compass', 'Float plan filed'] },
    { title: 'Personal', items: ['LA Saltwater Fishing License', 'Polarized sunglasses + spare', 'Wide-brim hat', 'Sunscreen SPF 50+', 'Long-sleeve sun hoody', 'Rain jacket', 'Boat shoes', 'Water — 1 gal/person/day', 'Snacks + lunch (boudin!)', 'Bug spray', 'Cash $200', 'Phone in dry bag', 'Power bank'] },
  ];
  const allItems = sections.flatMap(s => s.items);
  const checkedCount = allItems.filter(i => packingList[i]).length;
  const pct = Math.round((checkedCount / allItems.length) * 100);

  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-1">
        <h2 className="display-font text-2xl text-stone-800">Pack List</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Personal — saves to your device</p>
      </div>
      <div className="card-edge bg-amber-50/80 rounded-sm p-3 border border-stone-300">
        <div className="flex justify-between items-center mb-2">
          <span className="mono-font text-xs tracking-widest text-stone-600">PROGRESS</span>
          <span className="display-font text-xl text-stone-800">{checkedCount}/{allItems.length}</span>
        </div>
        <div className="h-3 bg-stone-200 rounded-sm overflow-hidden border border-stone-400">
          <div className="h-full transition-all duration-500" style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #c2410c, #d97706)' }} />
        </div>
      </div>
      {sections.map((section, i) => (
        <div key={i} className="card-edge bg-amber-50/80 rounded-sm p-4 border border-stone-300">
          <h3 className="display-font text-lg text-stone-800 mb-2">{section.title}</h3>
          <ul className="space-y-1.5">
            {section.items.map((item, j) => (
              <li key={j}>
                <button onClick={() => togglePackItem(item)} className="flex items-start gap-2 w-full text-left text-sm text-stone-700 hover:bg-amber-100/50 rounded-sm px-1 py-0.5 transition-colors">
                  <span className={`flex-shrink-0 w-5 h-5 border-2 border-stone-700 rounded-sm flex items-center justify-center mt-0.5 ${packingList[item] ? 'bg-orange-700' : 'bg-amber-50'}`}>
                    {packingList[item] && <Check size={12} className="text-amber-50" strokeWidth={3} />}
                  </span>
                  <span className={packingList[item] ? 'line-through text-stone-400' : ''}>{item}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ============== LOG TAB ==============
function LogTab({ catches, addCatch, showForm, setShowForm, angler, setPhotoModal }) {
  return (
    <div className="space-y-3 mt-2">
      <div className="text-center mb-1">
        <h2 className="display-font text-2xl text-stone-800">Catch Log</h2>
        <div className="wave-divider mx-auto max-w-[120px] mt-1" />
        <p className="serif-font italic text-xs text-stone-600 mt-2">Live · syncs instantly across the crew</p>
      </div>
      <button onClick={() => setShowForm(!showForm)} className="w-full card-edge bg-stone-800 text-amber-50 rounded-sm py-3 mono-font tracking-wider hover:bg-stone-700 transition-colors flex items-center justify-center gap-2">
        {showForm ? <><X size={16} /> CANCEL</> : <><Plus size={16} /> LOG A CATCH</>}
      </button>
      {showForm && <CatchForm onSubmit={(data) => { addCatch(data); setShowForm(false); }} angler={angler} />}
      {catches.length === 0 ? (
        <div className="text-center py-8 text-stone-500">
          <Fish size={48} className="mx-auto mb-2 opacity-30" />
          <p className="serif-font italic">No fish in the boat yet...</p>
          <p className="mono-font text-xs tracking-wider mt-1">FIRST CAST IS LOADING</p>
        </div>
      ) : (catches.map((c) => <CatchCard key={c.id} catch_={c} setPhotoModal={setPhotoModal} />))}
    </div>
  );
}

function CatchForm({ onSubmit, angler }) {
  const [form, setForm] = useState({ species: 'Speckled Trout', length: '', location: 'Lake Mechant', lure: '', notes: '', photo: null });
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const update = (k, v) => setForm({ ...form, [k]: v });

  async function handlePhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(''); setPhotoLoading(true);
    try {
      const compressed = await compressImage(file, 1200, 0.7);
      const sizeKB = (compressed.length * 0.75) / 1024;
      if (sizeKB > 800) {
        const recompressed = await compressImage(file, 900, 0.55);
        update('photo', recompressed);
      } else update('photo', compressed);
    } catch (err) {
      setPhotoError('Could not load photo. Try a different one.');
    } finally { setPhotoLoading(false); }
  }

  function submit() { if (!form.length) return; onSubmit(form); }

  return (
    <div className="card-edge bg-amber-100/80 rounded-sm p-4 border-2 border-stone-700 fade-in">
      <div className="display-font text-lg text-stone-800 mb-3">📝 New Entry</div>
      <div className="space-y-2.5 text-sm">
        <Field label="SPECIES">
          <select value={form.species} onChange={e => update('species', e.target.value)} className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm">
            <option>Speckled Trout</option><option>Redfish</option><option>Black Drum</option>
            <option>Flounder</option><option>Sheepshead</option><option>White Trout</option><option>Other</option>
          </select>
        </Field>
        <Field label="LENGTH (in)">
          <input type="number" inputMode="decimal" step="0.25" value={form.length} onChange={e => update('length', e.target.value)} placeholder="18.5" className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm" />
        </Field>
        <Field label="LOCATION">
          <select value={form.location} onChange={e => update('location', e.target.value)} className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm">
            <option>Lake Mechant</option><option>Bayou Raccourci</option><option>Goose Bay</option>
            <option>Grand Pass</option><option>Sister Lake</option><option>Lake De Cade</option>
            <option>Lake Pelto</option><option>Caillou Boca</option><option>Timbalier Island</option>
            <option>The Pickets</option><option>Mardi Gras Rig</option><option>Blue Point Rigs</option>
            <option>Bayou Dularge</option><option>Bayou Grand Caillou</option><option>Other</option>
          </select>
        </Field>
        <Field label="LURE / BAIT">
          <input type="text" value={form.lure} onChange={e => update('lure', e.target.value)} placeholder="Live shrimp under cork" className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm" />
        </Field>
        <Field label="NOTES">
          <textarea value={form.notes} onChange={e => update('notes', e.target.value)} placeholder="Falling tide, slick water..." rows="2" className="w-full px-2 py-1.5 border-2 border-stone-700 bg-amber-50 rounded-sm resize-none" />
        </Field>
        <Field label="PHOTO (OPTIONAL)">
          {form.photo ? (
            <div className="relative">
              <img src={form.photo} alt="Catch" className="w-full max-h-48 object-cover rounded-sm border-2 border-stone-700" />
              <button onClick={() => update('photo', null)} className="absolute top-1 right-1 bg-stone-900/80 text-amber-50 rounded-full p-1 hover:bg-red-700"><X size={14} /></button>
            </div>
          ) : (
            <label className="flex items-center justify-center gap-2 w-full px-3 py-3 border-2 border-dashed border-stone-700 bg-amber-50/50 rounded-sm cursor-pointer hover:bg-amber-100/50 transition-colors">
              <Camera size={18} className="text-stone-700" />
              <span className="mono-font text-xs tracking-wider text-stone-700">{photoLoading ? 'PROCESSING...' : 'TAP TO ADD PHOTO'}</span>
              <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} disabled={photoLoading} className="hidden" />
            </label>
          )}
          {photoError && <div className="text-xs text-red-700 mt-1">{photoError}</div>}
        </Field>
        <button onClick={submit} disabled={!form.length || photoLoading} className="w-full mt-2 px-4 py-2 bg-orange-800 text-amber-50 rounded-sm hover:bg-orange-700 disabled:opacity-40 mono-font text-sm tracking-wider">📌 PIN THIS CATCH</button>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <div className="mono-font text-[10px] tracking-widest text-stone-600 mb-0.5">{label}</div>
      {children}
    </div>
  );
}

function CatchCard({ catch_, setPhotoModal }) {
  const c = catch_;
  const date = new Date(c.timestamp);
  const isRed = c.species?.toLowerCase().includes('red');
  const isTrout = c.species?.toLowerCase().includes('trout');
  const accent = isRed ? 'border-red-700 bg-red-50/80' : isTrout ? 'border-cyan-800 bg-cyan-50/80' : 'border-stone-600 bg-amber-50/80';
  const emoji = isRed ? '🔴' : isTrout ? '🐟' : '🎣';

  return (
    <div className={`card-edge rounded-sm p-3 border-l-4 ${accent} fade-in pin`}>
      <div className="flex justify-between items-start mb-1.5">
        <div className="flex items-center gap-2">
          <span className="text-xl">{emoji}</span>
          <div>
            <div className="display-font text-base text-stone-800 leading-tight">{c.species}</div>
            <div className="mono-font text-[10px] tracking-widest text-stone-500">
              {c.angler.toUpperCase()} · {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
            </div>
          </div>
        </div>
        {c.length && <div className="text-right"><div className="display-font text-2xl text-orange-800 leading-none">{c.length}"</div></div>}
      </div>
      {c.photo && (
        <button onClick={() => setPhotoModal(c.photo)} className="block w-full mt-2 mb-2 hover:opacity-90 transition-opacity">
          <img src={c.photo} alt="Catch" className="w-full max-h-64 object-cover rounded-sm border border-stone-300" />
        </button>
      )}
      {c.location && <div className="flex items-center gap-1 text-xs text-stone-600 mb-1"><MapPin size={11} /> {c.location}</div>}
      {c.lure && <div className="text-xs text-stone-700 serif-font italic">on {c.lure}</div>}
      {c.notes && <div className="text-xs text-stone-600 mt-1.5 border-t border-stone-300/50 pt-1.5">{c.notes}</div>}
    </div>
  );
}
