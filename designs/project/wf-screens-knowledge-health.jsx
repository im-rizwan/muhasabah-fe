// Knowledge + Health screens

// 19. Islamic Study
function ScrLogStudy() {
  return (
    <WFPhone label="19 · Islamic Study" activeTab="track">
      <WFTopBar title="Islamic Study" arabic="طلب العلم" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>SUBJECT</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom: 14 }}>
          {['Aqeedah','Fiqh','Hadith','Seerah','History','General'].map((s,i)=>(
            <WFPill key={i} active={s==='Fiqh'}>{s}</WFPill>
          ))}
          <WFPill color={wfColors.mute}>+ Add</WFPill>
        </div>
        <div style={{ display:'flex', gap: 8, marginBottom: 12 }}>
          <div style={{ flex:1 }}><WFInput label="Hours" value="0" /></div>
          <div style={{ flex:1 }}><WFInput label="Minutes" value="45" /></div>
        </div>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>MODE</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom: 14 }}>
          {['Book','Online','Lecture','Teacher','Podcast','Other'].map((m,i)=>(
            <WFPill key={i} active={m==='Lecture'}>{m}</WFPill>
          ))}
        </div>
        <WFInput label="Source / Teacher (opt.)" placeholder="e.g. Sh. Y. Qadhi" />
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Key takeaway" placeholder="One thing to remember…" rows={3} />
        <WFButton>Log Study</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 20. Dunya Skills
function ScrLogSkill() {
  return (
    <WFPhone label="20 · Dunya Skill" activeTab="track">
      <WFTopBar title="Dunya Skill" arabic="مهارة" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Skill" value="Arabic grammar" icon="target" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFInput label="Pending topic" value="Conjugation of Form II verbs" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFSlider label="Progress" value={62} min={0} max={100} unit="%" />
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="What did you practise?" rows={3} />
        <WFButton>Log Skill</WFButton>
        <div style={{ marginTop: 16, padding: 10, borderLeft: `3px solid ${wfColors.plum}`, background: wfColors.plumSoft, borderRadius: 4 }} className="rough">
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.ink, fontWeight: 700 }}>Manage skills</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute }}>Add, rename, or archive in Settings → Tracking</div>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 21. Fitness
function ScrLogFitness() {
  return (
    <WFPhone label="21 · Fitness" activeTab="track">
      <WFTopBar title="Physical Fitness" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Activity" value="Running" icon="run" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <div style={{ display:'flex', gap: 8, marginBottom: 12 }}>
          <div style={{ flex:2 }}><WFInput label="Quantity" value="20" /></div>
          <div style={{ flex:1 }}>
            <div style={{ fontFamily: wfFont.hand, fontSize: 12, marginBottom: 5, fontWeight: 700 }}>Unit</div>
            <div style={{ display:'flex', gap: 4 }}>
              <WFPill active>min</WFPill>
              <WFPill>reps</WFPill>
            </div>
          </div>
        </div>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>INTENSITY</div>
        <div style={{ display:'flex', gap: 6, marginBottom: 14 }}>
          <WFPill>Low</WFPill>
          <WFPill active>Medium</WFPill>
          <WFPill>High</WFPill>
        </div>
        <WFInput label="Date" value="Today · 06:30" icon="calendar" />
        <WFInput label="Notes" placeholder="How did it feel?" rows={2} />
        <WFButton>Log Exercise</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 22. Nutrition
function ScrLogNutrition() {
  return (
    <WFPhone label="22 · Nutrition" activeTab="track">
      <WFTopBar title="Nutrition" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Food" value="Dates (Ajwa)" icon="food" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFBox padding="12px" fill={wfColors.accentSoft} style={{ marginBottom: 12 }}>
          <WFCheck label="I consumed this food" checked={true} />
        </WFBox>
        <WFInput label="Quantity" value="7 dates" note="e.g. 1 cup, handful, 100g" />
        <WFInput label="Date" value="Today · 05:00 (pre-Fajr)" icon="calendar" />
        <WFInput label="Notes" placeholder="Sunnah of the Prophet ﷺ" rows={2} />
        <WFButton>Log Food</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 23. Sleep
function ScrLogSleep() {
  return (
    <WFPhone label="23 · Sleep" activeTab="track">
      <WFTopBar title="Sleep & Rest" arabic="النوم" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ display:'flex', gap: 8, marginBottom: 12 }}>
          <div style={{ flex:1 }}><WFInput label="Bedtime" value="22:45" icon="moon" /></div>
          <div style={{ flex:1 }}><WFInput label="Woke up" value="04:50" icon="clock" /></div>
        </div>
        <WFBox padding="12px" fill={wfColors.cream} style={{ marginBottom: 12 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
            <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700 }}>DURATION</div>
            <div style={{ fontFamily: wfFont.sketch, fontSize: 26, color: wfColors.accent, fontWeight: 700, lineHeight: 1 }}>6h 5m</div>
          </div>
          <svg width="100%" height="30" viewBox="0 0 280 30" className="rough" style={{ marginTop: 6 }}>
            <rect x="0" y="10" width="280" height="10" rx="5" fill={wfColors.paper2} stroke={wfColors.ink} strokeWidth="1"/>
            <rect x="200" y="10" width="80" height="10" rx="5" fill={wfColors.accent} />
            <rect x="0" y="10" width="60" height="10" rx="5" fill={wfColors.accent} />
            <text x="0" y="8" fontFamily="Kalam" fontSize="8" fill={wfColors.mute}>22:45</text>
            <text x="255" y="8" fontFamily="Kalam" fontSize="8" fill={wfColors.mute}>04:50</text>
          </svg>
        </WFBox>
        <WFSlider label="Sleep quality" value={3} min={1} max={5} unit="/5" labels={['poor','','ok','','restful']} />
        <WFInput label="Date" value="Mon 18 Apr" icon="calendar" />
        <WFInput label="Notes" placeholder="Dreams, interruptions…" rows={2} />
        <WFButton>Log Sleep</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 24. Fitrah
function ScrLogFitrah() {
  return (
    <WFPhone label="24 · Fitrah" activeTab="track">
      <WFTopBar title="Fitrah Practices" arabic="الفطرة" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute, marginBottom: 10 }}>
          Select any practices you did today. Check at least one.
        </div>
        <WFBox padding="4px 10px">
          <WFCheck label="Miswak / brushed teeth" checked={true} />
          <WFCheck label="Clipped nails" checked={false} />
          <WFCheck label="Trimmed moustache" checked={false} />
          <WFCheck label="Ghusl / full bath" checked={true} />
          <WFCheck label="Washed hands before eating" checked={true} />
          <WFCheck label="Applied perfume / oil" checked={false} />
          <WFCheck label="Istinja" checked={true} />
        </WFBox>
        <div style={{ margin:'10px 0 14px' }}>
          <WFPill color={wfColors.mute}>+ Add practice</WFPill>
        </div>
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="Optional" rows={2} />
        <WFButton>Log Fitrah</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

Object.assign(window, { ScrLogStudy, ScrLogSkill, ScrLogFitness, ScrLogNutrition, ScrLogSleep, ScrLogFitrah });
