// Ibadah logging screens: prayer, quran, dhikr, fasting, charity, other prayers

// 13. Log Daily Prayer
function ScrLogPrayer() {
  return (
    <WFPhone label="13 · Log Prayer" activeTab="track">
      <WFTopBar title="Log Prayer" arabic="الصلاة" left={<WFIcon name="back" />} right={<WFIcon name="more" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>WHICH PRAYER</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap: 6, marginBottom: 14 }}>
          {['Fajr','Zuhr','Asr','Maghrib','Isha','Jummah'].map((p,i)=>(
            <WFBox key={i} padding="8px 4px" style={{ textAlign:'center' }}
              fill={p==='Asr' ? wfColors.accent : 'transparent'}>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 16, fontWeight: 700, color: p==='Asr' ? wfColors.cream : wfColors.ink, lineHeight: 1 }}>{p}</div>
            </WFBox>
          ))}
        </div>

        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>STATUS</div>
        <WFRadio label="Prayed on time" checked={true} trailing={<WFIcon name="check" size={14} color={wfColors.accent} />} />
        <WFRadio label="Prayed late" />
        <WFRadio label="Qada (making up)" />
        <WFRadio label="Missed" />

        <div style={{ marginTop: 10, fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>LOCATION</div>
        <div style={{ display:'flex', gap: 6, flexWrap:'wrap', marginBottom: 10 }}>
          {['Masjid','Home (Jamaah)','Home (Solo)','Work','Other'].map((l,i)=>(
            <WFPill key={i} active={l==='Masjid'}>{l}</WFPill>
          ))}
          <WFPill color={wfColors.mute}>+ Add</WFPill>
        </div>

        <div style={{ marginTop: 6 }}>
          <WFSlider label="Khushu — how focused?" value={4} min={1} max={5} unit="/5" labels={['distracted','','neutral','','deep']} />
        </div>

        <WFInput label="Date" value="Today · Mon 18 Apr" icon="calendar" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFInput label="Reflection (optional)" placeholder="Any thoughts on this prayer?" rows={3} />

        <div style={{ marginTop: 4 }}><WFButton>Log Asr</WFButton></div>
      </WFScroll>
    </WFPhone>
  );
}

// 14. Log Quran
function ScrLogQuran() {
  return (
    <WFPhone label="14 · Log Quran" activeTab="track">
      <WFTopBar title="Log Quran" arabic="القرآن" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Surah" value="67 · Al-Mulk · الملك" icon="book" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>TYPE</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom: 14 }}>
          {['Recitation','Memorisation','Revision','Tafsir','Translation','Listening'].map((t,i)=>(
            <WFPill key={i} active={t==='Recitation'}>{t}</WFPill>
          ))}
        </div>
        <WFSlider label="Verses read" value={22} min={0} max={30} unit=" / 30" />
        <WFInput label="Juzz (optional)" value="Juzz 29" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="Ayat that touched you today?" rows={3} />
        <WFButton>Log Quran</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 15. Log Dhikr
function ScrLogDhikr() {
  return (
    <WFPhone label="15 · Log Dhikr" activeTab="track">
      <WFTopBar title="Dhikr & Dua" arabic="الذكر" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Azkar" value="Subhan-Allah · سبحان الله" icon="sparkle" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        {/* Tasbih counter */}
        <div style={{ display:'flex', justifyContent:'center', margin: '8px 0 14px' }}>
          <div style={{ position:'relative', width: 180, height: 180 }}>
            <svg width="180" height="180" viewBox="0 0 180 180" className="rough-lg">
              <circle cx="90" cy="90" r="76" stroke={wfColors.ink} strokeWidth="1.8" fill={wfColors.accentSoft} />
              <circle cx="90" cy="90" r="62" stroke={wfColors.accent} strokeWidth="1.4" fill="none" strokeDasharray="4 3" />
            </svg>
            <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 54, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>33</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, marginTop: 4 }}>tap anywhere to count</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 2 }}>target: 100</div>
            </div>
          </div>
        </div>
        <div style={{ display:'flex', gap: 6, justifyContent:'center', marginBottom: 14 }}>
          <WFPill>Reset</WFPill>
          <WFPill>−1</WFPill>
          <WFPill>Set target</WFPill>
        </div>
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="How did this feel?" rows={2} />
        <WFButton>Save count</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 16. Log Fasting
function ScrLogFast() {
  return (
    <WFPhone label="16 · Log Fast" activeTab="track">
      <WFTopBar title="Fasting" arabic="الصيام" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFBox padding="14px" fill={wfColors.accentSoft} style={{ marginBottom: 14 }}>
          <WFCheck label="I fasted today" checked={true} sub="May Allah accept it." />
        </WFBox>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>TYPE OF FAST</div>
        <WFRadio label="Ramadan" checked={false} />
        <WFRadio label="Ayyam al-Bidh (13th–15th)" checked={true} />
        <WFRadio label="Arafah" />
        <WFRadio label="Ashura" />
        <WFRadio label="Monday / Thursday (Sunnah)" />
        <div style={{ padding: '6px 0 14px' }}>
          <WFPill color={wfColors.mute}>+ Add custom type</WFPill>
        </div>
        <WFInput label="Date" value="Today · 14 Shawwal" icon="calendar" />
        <WFInput label="Reflection" placeholder="How was your fast?" rows={3} />
        <WFButton>Log Fast</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 17. Log Charity
function ScrLogCharity() {
  return (
    <WFPhone label="17 · Log Charity" activeTab="track">
      <WFTopBar title="Charity" arabic="الصدقة" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFBox padding="14px" fill={wfColors.accentSoft} style={{ marginBottom: 14 }}>
          <WFCheck label="I gave charity today" checked={true} />
        </WFBox>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>TYPE</div>
        <div style={{ display:'flex', gap: 6, marginBottom: 14, flexWrap:'wrap' }}>
          <WFPill>Zakah</WFPill>
          <WFPill active>Sadaqah</WFPill>
          <WFPill>Jariya</WFPill>
          <WFPill color={wfColors.mute}>+ Add</WFPill>
        </div>
        <WFInput label="Amount (optional)" placeholder="e.g. 50" right={<span style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute }}>USD</span>} />
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="Recipient / intention (private)" rows={2} />
        <WFButton>Log Charity</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 18. Log Other Prayer
function ScrLogOtherPrayer() {
  return (
    <WFPhone label="18 · Other prayer" activeTab="track">
      <WFTopBar title="Other Prayer" arabic="نوافل" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap: 8, marginBottom: 14 }}>
          {[
            {n:'Tahajjud', ar:'تهجد'},
            {n:'Duha', ar:'الضحى'},
            {n:'Witr', ar:'الوتر'},
            {n:'Eid', ar:'العيد'},
          ].map((p,i)=>(
            <WFBox key={i} padding="10px" style={{ textAlign:'center' }} fill={p.n==='Duha' ? wfColors.accent : 'transparent'}>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 18, fontWeight: 700, color: p.n==='Duha' ? wfColors.cream : wfColors.ink }}>{p.n}</div>
              <WFArabic text={p.ar} size={12} />
            </WFBox>
          ))}
        </div>
        <div style={{ marginBottom: 14 }}>
          <WFPill color={wfColors.mute}>+ Add custom type</WFPill>
        </div>
        <WFInput label="Rakats" value="2" right={<span style={{ display:'flex', gap: 6 }}><WFPill>−</WFPill><WFPill>+</WFPill></span>} />
        <WFInput label="Date" value="Today · 05:40" icon="calendar" />
        <WFInput label="Notes" placeholder="Optional reflection" rows={2} />
        <WFButton>Log Prayer</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

Object.assign(window, { ScrLogPrayer, ScrLogQuran, ScrLogDhikr, ScrLogFast, ScrLogCharity, ScrLogOtherPrayer });
