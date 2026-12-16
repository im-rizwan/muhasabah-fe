// Home screen + primary navigation hub screens

// 10. Home Dashboard — the hero
function ScrHome() {
  return (
    <WFPhone label="10 · Home" activeTab="home" showFab={true}>
      {/* greeting */}
      <div style={{ padding: '4px 16px 8px', display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700 }}>Mon, 18 April</div>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>As-salām, Amina</div>
          <WFArabic text="السَّلَامُ عَلَيْك" size={13} muted />
        </div>
        <div style={{ display:'flex', gap: 10 }}>
          <WFIcon name="bell" size={20} />
          <div style={{ width: 28, height: 28, borderRadius: '50%', border: `1.4px solid ${wfColors.ink}`, display:'flex', alignItems:'center', justifyContent:'center', fontFamily: wfFont.sketch, fontSize: 15, fontWeight: 700 }} className="rough">A</div>
        </div>
      </div>

      <WFScroll>
        {/* Next prayer hero card */}
        <WFBox fill={wfColors.accentSoft} padding="14px" style={{ marginBottom: 12, position:'relative' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
            <div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.ink, fontWeight: 700, letterSpacing: 0.4 }}>NEXT PRAYER</div>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 32, fontWeight: 700, color: wfColors.accent, lineHeight: 1 }}>Asr</div>
              <WFArabic text="العصر" size={16} />
              <div style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.ink, marginTop: 4 }}>in 1h 24m · 15:42</div>
            </div>
            {/* completion ring */}
            <div style={{ position:'relative', width: 86, height: 86 }}>
              <svg width="86" height="86" viewBox="0 0 86 86" className="rough">
                <circle cx="43" cy="43" r="36" stroke={wfColors.paper2} strokeWidth="6" fill="none" />
                <circle cx="43" cy="43" r="36" stroke={wfColors.accent} strokeWidth="6" fill="none"
                  strokeDasharray={`${(2/5)*226} 226`} strokeLinecap="round" transform="rotate(-90 43 43)" />
              </svg>
              <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
                <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>2/5</div>
                <div style={{ fontFamily: wfFont.hand, fontSize: 8, color: wfColors.mute }}>prayers</div>
              </div>
            </div>
          </div>
          {/* prayer chips */}
          <div style={{ display:'flex', gap: 6, marginTop: 12 }}>
            {[
              { n:'Fajr', t:'05:12', done:true },
              { n:'Zuhr', t:'12:30', done:true },
              { n:'Asr', t:'15:42', done:false, next:true },
              { n:'Maghrib', t:'18:54', done:false },
              { n:'Isha', t:'20:22', done:false },
            ].map((p,i) => (
              <div key={i} className="rough" style={{
                flex:1, padding: '5px 2px', borderRadius: 5,
                border: `1.2px ${p.next ? 'solid' : p.done ? 'solid' : 'dashed'} ${p.done ? wfColors.accent : p.next ? wfColors.ink : wfColors.mute2}`,
                background: p.done ? wfColors.accent : p.next ? wfColors.cream : 'transparent',
                textAlign:'center',
              }}>
                <div style={{ fontFamily: wfFont.hand, fontSize: 9, fontWeight: 700, color: p.done ? wfColors.cream : wfColors.ink }}>{p.n}</div>
                <div style={{ fontFamily: wfFont.hand, fontSize: 9, color: p.done ? wfColors.cream : wfColors.mute }}>{p.done ? '✓' : p.t}</div>
              </div>
            ))}
          </div>
        </WFBox>

        {/* Quick log */}
        <WFSection title="Quick log" right={<span style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>tap to add</span>} />
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
          {[
            { i:'mosque', l:'Prayer' },
            { i:'book',   l:'Quran' },
            { i:'sparkle',l:'Dhikr' },
            { i:'fast',   l:'Fast' },
          ].map((q,i)=>(
            <WFBox key={i} padding="8px 4px" style={{ textAlign:'center' }} fill={wfColors.cream}>
              <WFIcon name={q.i} size={22} color={wfColors.accent} />
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, marginTop: 4, color: wfColors.ink, fontWeight: 700 }}>{q.l}</div>
            </WFBox>
          ))}
        </div>

        {/* Today's garden (gentle streak) */}
        <WFBox padding="12px" style={{ marginBottom: 12 }} fill={wfColors.cream}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 8 }}>
            <div>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 18, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>Today’s garden</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>6 of 9 intentions tended</div>
            </div>
            <WFPill color={wfColors.accent} active><WFIcon name="leaf" size={12} color={wfColors.cream} /> 12 day gentle streak</WFPill>
          </div>
          <svg width="100%" height="60" viewBox="0 0 280 60" className="rough">
            <line x1="0" y1="52" x2="280" y2="52" stroke={wfColors.ink} strokeWidth="1.3" />
            {[
              {x:20,h:28,f:1}, {x:50,h:34,f:1}, {x:80,h:22,f:1}, {x:110,h:38,f:1},
              {x:140,h:30,f:1}, {x:170,h:16,f:1}, {x:200,h:24,f:0},
              {x:230,h:20,f:0}, {x:260,h:26,f:0},
            ].map((p,i)=>(
              <g key={i}>
                <path d={`M ${p.x} 52 Q ${p.x-4} ${52-p.h*0.6} ${p.x} ${52-p.h}`} stroke={wfColors.accent} strokeWidth="1.3" fill="none" />
                <path d={`M ${p.x} ${52-p.h} Q ${p.x+6} ${52-p.h-4} ${p.x+4} ${52-p.h-8}`}
                  stroke={p.f ? wfColors.accent : wfColors.mute2} strokeWidth="1.3" fill={p.f ? wfColors.accentSoft : 'transparent'} />
                <path d={`M ${p.x} ${52-p.h*0.7} Q ${p.x-6} ${52-p.h*0.7-4} ${p.x-4} ${52-p.h*0.7-8}`}
                  stroke={p.f ? wfColors.accent : wfColors.mute2} strokeWidth="1.3" fill={p.f ? wfColors.accentSoft : 'transparent'} />
              </g>
            ))}
          </svg>
        </WFBox>

        {/* Hadith of day */}
        <WFBox padding="12px 14px" style={{ marginBottom: 12, borderStyle:'dashed' }} fill={wfColors.paper2}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, fontWeight: 700, letterSpacing: 0.4 }}>HADITH OF THE DAY</div>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 18, color: wfColors.ink, marginTop: 6, lineHeight: 1.15 }}>
            “The best of people are those who are the most beneficial to people.”
          </div>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 6 }}>
            — Prophet ﷺ · Sahih al-Jami
          </div>
        </WFBox>

        {/* Today's activities snippet */}
        <WFSection title="Today" right={<span style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.accent, fontWeight: 700 }}>view all →</span>} />
        {[
          { i:'mosque', l:'Fajr · prayed on time', s:'Masjid · Khushu 4/5', t:'05:18' },
          { i:'book',   l:'Quran · Al-Mulk',       s:'Recitation · 30 verses', t:'06:02' },
          { i:'sparkle',l:'Morning Azkar',         s:'100× Subhan-Allah', t:'07:10' },
        ].map((a,i)=>(
          <div key={i} style={{ display:'flex', gap: 10, alignItems:'center', padding: '8px 0', borderBottom: `1px dashed ${wfColors.mute2}` }}>
            <div className="rough" style={{ width: 28, height: 28, borderRadius: 6, background: wfColors.accentSoft, display:'flex', alignItems:'center', justifyContent:'center' }}>
              <WFIcon name={a.i} size={16} color={wfColors.accent} />
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink }}>{a.l}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{a.s}</div>
            </div>
            <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{a.t}</div>
          </div>
        ))}
      </WFScroll>
    </WFPhone>
  );
}

// 11. Track hub — all categories
function ScrTrack() {
  const cats = [
    { icon:'mosque',  name:'Ibadah',      ar:'عبادة',  count:'6 activities', tone:'accent' },
    { icon:'book',    name:'Knowledge',   ar:'علم',    count:'2 activities', tone:'plum' },
    { icon:'heart',   name:'Health',      ar:'صحّة',   count:'4 activities', tone:'warn' },
    { icon:'target',  name:'Time',        ar:'وقت',    count:'2 activities', tone:'ink' },
  ];
  const toneMap = {
    accent: { c: wfColors.accent, bg: wfColors.accentSoft },
    plum:   { c: wfColors.plum,   bg: wfColors.plumSoft },
    warn:   { c: wfColors.warn,   bg: wfColors.warnSoft },
    ink:    { c: wfColors.ink,    bg: wfColors.paper2 },
  };
  return (
    <WFPhone label="11 · Track hub" activeTab="track" showFab={true}>
      <WFTopBar title="Track" arabic="ماذا سجّلت اليوم؟" right={<WFIcon name="search" />} />
      <WFScroll>
        <div style={{ display:'flex', gap: 6, marginBottom: 12, overflow:'auto' }}>
          <WFPill active>All</WFPill>
          <WFPill>Today</WFPill>
          <WFPill>This week</WFPill>
          <WFPill>Custom</WFPill>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 10, marginBottom: 12 }}>
          {cats.map((c,i) => {
            const t = toneMap[c.tone];
            return (
              <WFBox key={i} padding="14px" fill={t.bg} style={{ minHeight: 112 }}>
                <WFIcon name={c.icon} size={26} color={t.c} />
                <div style={{ fontFamily: wfFont.sketch, fontSize: 20, fontWeight: 700, color: wfColors.ink, marginTop: 6, lineHeight: 1 }}>{c.name}</div>
                <WFArabic text={c.ar} size={12} muted />
                <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 4 }}>{c.count}</div>
              </WFBox>
            );
          })}
        </div>

        <WFSection title="Recent" />
        {[
          { cat:'Ibadah',    item:'Zuhr · Prayed on time', time:'1h ago', icon:'mosque' },
          { cat:'Knowledge', item:'Fiqh · 45 min',          time:'2h ago', icon:'book' },
          { cat:'Health',    item:'Run · 20 min',           time:'Yday',  icon:'run' },
          { cat:'Time',      item:'Task · Finish report',   time:'Yday',  icon:'list' },
        ].map((r,i)=>(
          <WFBox key={i} padding="10px" style={{ marginBottom: 6, display:'flex', alignItems:'center', gap: 10 }}>
            <WFIcon name={r.icon} size={18} color={wfColors.accent} />
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink }}>{r.item}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{r.cat} · {r.time}</div>
            </div>
            <WFIcon name="chevron" size={14} color={wfColors.mute} />
          </WFBox>
        ))}
      </WFScroll>
    </WFPhone>
  );
}

// 12. Log picker sheet (from FAB)
function ScrLogPicker() {
  return (
    <WFPhone label="12 · Log sheet (FAB tap)" activeTab="home">
      {/* dimmed background hinted */}
      <div style={{ flex:1, position:'relative', background:'rgba(42,36,32,0.25)' }}>
        <div style={{ position:'absolute', bottom: 0, left: 0, right: 0, background: wfColors.cream, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, borderTop: `1.5px solid ${wfColors.ink}` }} className="rough">
          <div style={{ width: 40, height: 4, borderRadius: 2, background: wfColors.mute2, margin: '0 auto 12px' }} />
          <div style={{ fontFamily: wfFont.sketch, fontSize: 22, fontWeight: 700, color: wfColors.ink, textAlign:'center' }}>What did you do?</div>
          <WFArabic text="ماذا سجّلت؟" size={13} muted />
          <div style={{ textAlign:'center', marginBottom: 12 }} />
          <div className="rough" style={{ border: `1.3px solid ${wfColors.ink}`, borderRadius: 6, padding: '8px 10px', display:'flex', alignItems:'center', gap: 8, marginBottom: 14 }}>
            <WFIcon name="search" size={14} color={wfColors.mute} />
            <span style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute }}>Search any activity…</span>
            <WFIcon name="mic" size={14} color={wfColors.mute} />
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap: 8 }}>
            {[
              {i:'mosque', l:'Prayer'},
              {i:'book', l:'Quran'},
              {i:'sparkle', l:'Dhikr'},
              {i:'fast', l:'Fast'},
              {i:'hand-coin', l:'Charity'},
              {i:'leaf', l:'Study'},
              {i:'target', l:'Skill'},
              {i:'run', l:'Fitness'},
              {i:'food', l:'Food'},
              {i:'moon', l:'Sleep'},
              {i:'heart', l:'Fitrah'},
              {i:'list', l:'Task'},
            ].map((q,i)=>(
              <WFBox key={i} padding="10px 4px" style={{ textAlign:'center' }} fill={wfColors.paper2}>
                <WFIcon name={q.i} size={20} color={wfColors.accent} />
                <div style={{ fontFamily: wfFont.hand, fontSize: 10, fontWeight: 700, color: wfColors.ink, marginTop: 4 }}>{q.l}</div>
              </WFBox>
            ))}
          </div>
        </div>
      </div>
    </WFPhone>
  );
}

Object.assign(window, { ScrHome, ScrTrack, ScrLogPicker });
