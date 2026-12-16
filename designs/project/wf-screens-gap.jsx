// Gap-fill screens: onboarding category opt-in, custom item modal,
// daily muhasabah ritual, per-category empty states.

// 39. Onboarding · Category opt-in (bonus onboarding step)
function ScrCategoryOptIn() {
  const cats = [
    {i:'mosque',  n:'Ibadah',    ar:'عبادة', on:true,  sub:'Prayers, Quran, Dhikr, Fast, Charity'},
    {i:'book',    n:'Knowledge', ar:'علم',   on:true,  sub:'Islamic study, Dunya skills'},
    {i:'heart',   n:'Health',    ar:'صحّة',  on:true,  sub:'Fitness, nutrition, sleep, fitrah'},
    {i:'target',  n:'Time',      ar:'وقت',   on:false, sub:'Tasks, intentions'},
  ];
  return (
    <WFPhone label="39 · Onboarding · What to track" showTabBar={false}>
      <WFTopBar title="Choose what to track" left={<WFIcon name="back" />} subtitle="You can change this anytime" />
      <WFScroll>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, lineHeight: 1.4, marginBottom: 14 }}>
          We’ll only show the categories you turn on. Less noise, more focus.
        </div>
        {cats.map((c,i)=>(
          <WFBox key={i} padding="12px" style={{ marginBottom: 8, display:'flex', alignItems:'center', gap: 12 }} fill={c.on ? wfColors.accentSoft : 'transparent'}>
            <WFIcon name={c.i} size={22} color={c.on ? wfColors.accent : wfColors.mute} />
            <div style={{ flex:1 }}>
              <div style={{ display:'flex', gap: 6, alignItems:'baseline' }}>
                <div style={{ fontFamily: wfFont.sketch, fontSize: 20, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>{c.n}</div>
                <WFArabic text={c.ar} size={12} muted />
              </div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 2 }}>{c.sub}</div>
            </div>
            <div style={{ width: 34, height: 20, borderRadius: 999, border:`1.3px solid ${wfColors.ink}`, background: c.on ? wfColors.accent : 'transparent', position:'relative' }} className="rough">
              <div style={{ position:'absolute', top: 2, left: c.on ? 16 : 2, width: 14, height: 14, borderRadius:'50%', background: wfColors.cream, border:`1px solid ${wfColors.ink}` }} />
            </div>
          </WFBox>
        ))}
        <div style={{ marginTop: 14 }}><WFButton>Continue</WFButton></div>
        <div style={{ marginTop: 8, textAlign:'center', fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>
          Skip · enable all
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 40. Add/edit custom item modal (Add new dhikr)
function ScrAddCustomItem() {
  return (
    <WFPhone label="40 · Add custom item modal" activeTab="me">
      <div style={{ flex:1, position:'relative', background:'rgba(42,36,32,0.3)' }}>
        <div className="rough" style={{
          position:'absolute', left: 14, right: 14, top: '50%', transform: 'translateY(-50%)',
          background: wfColors.cream, border: `1.8px solid ${wfColors.ink}`, borderRadius: 10,
          padding: 18, boxShadow: `3px 3px 0 ${wfColors.ink}`,
        }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom: 4 }}>
            <div>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 22, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>Add new dhikr</div>
              <WFArabic text="أضف ذكراً" size={13} muted />
            </div>
            <WFIcon name="x" size={18} color={wfColors.mute} />
          </div>
          <div style={{ height: 10 }} />
          <WFInput label="Name (English / transliteration)" placeholder="e.g. Hasbunallahu wa ni'mal wakeel" />
          <WFInput label="Arabic (optional)" placeholder="حسبنا الله ونعم الوكيل" />
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>DEFAULT TARGET</div>
          <div style={{ display:'flex', gap: 6, marginBottom: 14 }}>
            <WFPill size="md">33×</WFPill>
            <WFPill size="md" active>100×</WFPill>
            <WFPill size="md">500×</WFPill>
            <WFPill size="md">Custom</WFPill>
          </div>
          <div style={{ display:'flex', gap: 8 }}>
            <div style={{ flex:1 }}><WFButton variant="secondary" size="md">Cancel</WFButton></div>
            <div style={{ flex:1 }}><WFButton size="md">Save</WFButton></div>
          </div>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 10, textAlign:'center' }}>
            Will appear in the dropdown next time you log dhikr.
          </div>
        </div>
      </div>
    </WFPhone>
  );
}

// 41. Daily Muhasabah ritual — the end-of-day reflection
function ScrMuhasabah() {
  return (
    <WFPhone label="41 · Daily Muhasabah" activeTab="home">
      <WFTopBar title="Tonight’s Muhasabah" arabic="محاسبة الليلة" left={<WFIcon name="x" />} />
      <WFScroll>
        <WFBox padding="14px" fill={wfColors.accentSoft} style={{ marginBottom: 12 }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.ink, fontWeight: 700, letterSpacing: 0.4 }}>MONDAY 18 APRIL · 10:30 PM</div>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 24, fontWeight: 700, color: wfColors.ink, marginTop: 4, lineHeight: 1.1 }}>
            A quiet moment. How did today go?
          </div>
        </WFBox>

        {/* Today in 1 glance */}
        <WFSection title="Today at a glance" />
        <WFBox padding="12px" style={{ marginBottom: 12 }} fill={wfColors.cream}>
          <div style={{ display:'flex', gap: 8, marginBottom: 10 }}>
            {[
              {n:'Prayers', v:'5/5', c:wfColors.accent},
              {n:'Quran',   v:'30v',  c:wfColors.accent},
              {n:'Dhikr',   v:'233',  c:wfColors.accent},
              {n:'Sleep',   v:'6h',   c:wfColors.warn},
            ].map((s,i)=>(
              <div key={i} style={{ flex:1, textAlign:'center' }}>
                <div style={{ fontFamily: wfFont.sketch, fontSize: 22, fontWeight: 700, color: s.c, lineHeight: 1 }}>{s.v}</div>
                <div style={{ fontFamily: wfFont.hand, fontSize: 9, color: wfColors.mute }}>{s.n}</div>
              </div>
            ))}
          </div>
          <div style={{ fontFamily: wfFont.body, fontSize: 11, color: wfColors.mute, textAlign:'center' }}>
            Prayers on time · Quran read after Fajr · sleep was short
          </div>
        </WFBox>

        {/* Prompted reflections */}
        <WFSection title="Three questions" />
        <WFBox padding="12px" style={{ marginBottom: 8 }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.accent, fontWeight: 700, marginBottom: 4 }}>1 · GRATITUDE</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, marginBottom: 6 }}>What is one thing you’re grateful to Allah for today?</div>
          <div className="rough" style={{ minHeight: 42, border: `1.3px dashed ${wfColors.mute2}`, borderRadius: 6, padding: '8px 10px', fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute }}>
            Safe journey home…
          </div>
        </WFBox>
        <WFBox padding="12px" style={{ marginBottom: 8 }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.warn, fontWeight: 700, marginBottom: 4 }}>2 · REPAIR</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, marginBottom: 6 }}>Is there something you want to seek forgiveness for?</div>
          <div className="rough" style={{ minHeight: 42, border: `1.3px dashed ${wfColors.mute2}`, borderRadius: 6, padding: '8px 10px', fontFamily: wfFont.body, fontSize: 11, color: wfColors.mute2 }}>
            (private — astaghfirullah)
          </div>
        </WFBox>
        <WFBox padding="12px" style={{ marginBottom: 12 }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.plum, fontWeight: 700, marginBottom: 4 }}>3 · TOMORROW</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, marginBottom: 6 }}>One small intention for tomorrow?</div>
          <div className="rough" style={{ minHeight: 42, border: `1.3px dashed ${wfColors.mute2}`, borderRadius: 6, padding: '8px 10px', fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute }}>
            Pray Fajr in the masjid…
          </div>
        </WFBox>

        {/* Dua close */}
        <WFBox padding="12px 14px" fill={wfColors.paper2} style={{ borderStyle:'dashed', marginBottom: 12 }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, fontWeight: 700 }}>DUA BEFORE SLEEP</div>
          <WFArabic text="بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا" size={16} />
          <div style={{ fontFamily: wfFont.body, fontSize: 11, color: wfColors.mute, marginTop: 4, fontStyle: 'italic' }}>
            “In Your name, O Allah, I die and I live.”
          </div>
        </WFBox>

        <WFButton icon="moon">Complete muhasabah</WFButton>
        <div style={{ textAlign:'center', fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, marginTop: 8 }}>
          Skip for tonight
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 42. Empty state — Ibadah (no prayers logged yet)
function ScrEmptyIbadah() {
  return (
    <WFPhone label="42 · Empty state · Ibadah" activeTab="track">
      <WFTopBar title="Ibadah" arabic="عبادة" left={<WFIcon name="back" />} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding: 28, textAlign:'center' }}>
        <svg width="150" height="130" viewBox="0 0 150 130" className="rough-lg">
          <g stroke={wfColors.accent} strokeWidth="1.6" fill="none">
            <path d="M 30 110 Q 30 60 75 40 Q 120 60 120 110 Z" fill={wfColors.accentSoft}/>
            <path d="M 50 110 L 50 85 Q 50 78 58 78 Q 66 78 66 85 L 66 110 M 84 110 L 84 85 Q 84 78 92 78 Q 100 78 100 85 L 100 110" />
            <path d="M 75 40 Q 75 32 70 28 M 75 40 Q 75 32 80 28" />
            <circle cx="75" cy="24" r="3" fill={wfColors.accent}/>
          </g>
        </svg>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, marginTop: 14, lineHeight: 1 }}>
          Begin with Fajr
        </div>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 10, lineHeight: 1.4 }}>
          Every journey of ibadah begins with a single sincere intention. Log your first prayer and your garden will start to grow.
        </div>
        <div style={{ marginTop: 20, width: '100%' }}>
          <WFButton icon="plus">Log a prayer</WFButton>
          <div style={{ marginTop: 8 }}><WFButton variant="secondary">Browse other activities</WFButton></div>
        </div>
      </div>
    </WFPhone>
  );
}

// 43. Empty state — Knowledge (no skills yet)
function ScrEmptyKnowledge() {
  return (
    <WFPhone label="43 · Empty · Knowledge" activeTab="track">
      <WFTopBar title="Knowledge" arabic="علم" left={<WFIcon name="back" />} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding: 28, textAlign:'center' }}>
        <svg width="140" height="130" viewBox="0 0 140 130" className="rough-lg">
          <g stroke={wfColors.plum} strokeWidth="1.6" fill="none">
            <path d="M 20 40 Q 50 30 70 40 Q 90 30 120 40 L 120 100 Q 90 90 70 100 Q 50 90 20 100 Z" fill={wfColors.plumSoft}/>
            <line x1="70" y1="40" x2="70" y2="100" />
            <path d="M 30 55 L 60 50 M 30 65 L 58 60 M 30 75 L 60 72 M 80 50 L 110 55 M 82 60 L 110 65 M 80 72 L 110 75" />
          </g>
        </svg>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, marginTop: 14 }}>
          Seek, and keep seeking
        </div>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 10, lineHeight: 1.4 }}>
          No study sessions or skills yet. The angels lower their wings for the seeker of knowledge.
        </div>
        <div style={{ marginTop: 20, width:'100%' }}>
          <WFButton icon="plus">Log study session</WFButton>
          <div style={{ marginTop: 8 }}><WFButton variant="secondary">+ Add a skill to track</WFButton></div>
        </div>
      </div>
    </WFPhone>
  );
}

// 44. Empty state — Health
function ScrEmptyHealth() {
  return (
    <WFPhone label="44 · Empty · Health" activeTab="track">
      <WFTopBar title="Health" arabic="صحّة" left={<WFIcon name="back" />} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding: 28, textAlign:'center' }}>
        <svg width="140" height="130" viewBox="0 0 140 130" className="rough-lg">
          <g stroke={wfColors.warn} strokeWidth="1.8" fill="none">
            <path d="M 70 115 Q 20 80 20 50 Q 20 30 40 30 Q 58 30 70 50 Q 82 30 100 30 Q 120 30 120 50 Q 120 80 70 115 Z" fill={wfColors.warnSoft}/>
            <path d="M 30 65 L 55 65 L 60 55 L 68 75 L 75 60 L 82 70 L 110 70" stroke={wfColors.ink} strokeWidth="1.6"/>
          </g>
        </svg>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, marginTop: 14 }}>
          The body has a right over you
        </div>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 10, lineHeight: 1.4 }}>
          Hadith of the Prophet ﷺ. Start gently — fitness, food, sleep or fitrah.
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 8, marginTop: 20, width:'100%' }}>
          <WFBox padding="10px" style={{ textAlign:'center' }}><WFIcon name="run" size={20} color={wfColors.warn}/><div style={{fontFamily:wfFont.hand,fontSize:11,marginTop:4}}>Fitness</div></WFBox>
          <WFBox padding="10px" style={{ textAlign:'center' }}><WFIcon name="moon" size={20} color={wfColors.warn}/><div style={{fontFamily:wfFont.hand,fontSize:11,marginTop:4}}>Sleep</div></WFBox>
          <WFBox padding="10px" style={{ textAlign:'center' }}><WFIcon name="food" size={20} color={wfColors.warn}/><div style={{fontFamily:wfFont.hand,fontSize:11,marginTop:4}}>Nutrition</div></WFBox>
          <WFBox padding="10px" style={{ textAlign:'center' }}><WFIcon name="heart" size={20} color={wfColors.warn}/><div style={{fontFamily:wfFont.hand,fontSize:11,marginTop:4}}>Fitrah</div></WFBox>
        </div>
      </div>
    </WFPhone>
  );
}

// 45. Empty state — Time & Productivity
function ScrEmptyTime() {
  return (
    <WFPhone label="45 · Empty · Time" activeTab="track">
      <WFTopBar title="Time & Productivity" arabic="وقت" left={<WFIcon name="back" />} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding: 28, textAlign:'center' }}>
        <svg width="130" height="130" viewBox="0 0 130 130" className="rough-lg">
          <g stroke={wfColors.ink} strokeWidth="1.6" fill="none">
            <circle cx="65" cy="65" r="54" fill={wfColors.paper2}/>
            <circle cx="65" cy="65" r="54"/>
            <path d="M 65 65 L 65 30 M 65 65 L 90 80" strokeWidth="2.2"/>
            <circle cx="65" cy="65" r="3" fill={wfColors.ink}/>
            <path d="M 65 12 L 65 18 M 118 65 L 112 65 M 65 118 L 65 112 M 12 65 L 18 65"/>
          </g>
        </svg>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700, color: wfColors.ink, marginTop: 14 }}>
          Your time is a trust
        </div>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 10, lineHeight: 1.4 }}>
          No tasks or intentions yet. Begin with one sincere intention — the niyyah turns habits into worship.
        </div>
        <div style={{ marginTop: 20, width:'100%' }}>
          <WFButton icon="target">Set an intention</WFButton>
          <div style={{ marginTop: 8 }}><WFButton variant="secondary" icon="list">Add first task</WFButton></div>
        </div>
      </div>
    </WFPhone>
  );
}

Object.assign(window, { ScrCategoryOptIn, ScrAddCustomItem, ScrMuhasabah, ScrEmptyIbadah, ScrEmptyKnowledge, ScrEmptyHealth, ScrEmptyTime });
