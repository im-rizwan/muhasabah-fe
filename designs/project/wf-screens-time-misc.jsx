// Time & Productivity + Activity log + Insights screens

// 25. Tasks list + log
function ScrLogTask() {
  return (
    <WFPhone label="25 · Daily Task" activeTab="track">
      <WFTopBar title="New Task" arabic="مهمة" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="What do you need to do?" value="Call mother after Maghrib" />
        <WFInput label="Link to intention (opt.)" value="Strengthen silat-ar-rahim" icon="target" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>PRIORITY</div>
        <div style={{ display:'flex', gap: 6, marginBottom: 14 }}>
          <WFPill>Low</WFPill>
          <WFPill active>Medium</WFPill>
          <WFPill>High</WFPill>
        </div>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>STATUS</div>
        <div style={{ display:'flex', gap: 6, marginBottom: 14 }}>
          <WFPill active>Not started</WFPill>
          <WFPill>In progress</WFPill>
          <WFPill>Done</WFPill>
        </div>
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Notes" placeholder="Details…" rows={2} />
        <WFButton>Save Task</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 26. Intention
function ScrLogIntention() {
  return (
    <WFPhone label="26 · Intention" activeTab="track">
      <WFTopBar title="Intention" arabic="النيّة" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Intention" value="Read Quran daily" icon="target" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>DURATION</div>
        <WFBox padding="10px" style={{ marginBottom: 12 }} fill={wfColors.cream}>
          <div style={{ display:'flex', justifyContent:'space-between', fontFamily: wfFont.hand, fontSize: 12 }}>
            <span>From · 18 Apr</span>
            <span>To · 18 May</span>
          </div>
          {/* mini calendar range */}
          <svg width="100%" height="60" viewBox="0 0 280 60" className="rough" style={{ marginTop: 6 }}>
            {Array.from({length:30}).map((_,i)=>{
              const x = 10 + (i%15)*18, y = 10 + Math.floor(i/15)*22;
              const sel = i >= 0 && i < 30;
              return <rect key={i} x={x} y={y} width="14" height="14" rx="2" fill={sel ? wfColors.accentSoft : wfColors.paper2} stroke={wfColors.ink} strokeWidth="0.7"/>;
            })}
          </svg>
        </WFBox>
        <WFInput label="Date" value="Today" icon="calendar" />
        <WFInput label="Why this intention?" placeholder="Make it sincere for Allah." rows={3} />
        <WFButton>Set Intention</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 27. Activity log / history
function ScrActivityLog() {
  return (
    <WFPhone label="27 · Activity Log" activeTab="track">
      <WFTopBar title="History" left={<WFIcon name="back" />} right={<WFIcon name="filter" />} />
      <WFScroll>
        <div style={{ display:'flex', gap: 6, marginBottom: 12, overflow:'auto' }}>
          <WFPill active>All</WFPill><WFPill>Ibadah</WFPill><WFPill>Knowledge</WFPill><WFPill>Health</WFPill><WFPill>Time</WFPill>
        </div>
        {[
          { d:'Today · Mon 18 Apr', items:[
            {i:'mosque', t:'Zuhr · on time', s:'Masjid · Khushu 4/5', tm:'12:45'},
            {i:'book', t:'Al-Mulk · Recitation', s:'30 verses', tm:'06:02'},
            {i:'sparkle', t:'Morning Azkar', s:'100× Subhan-Allah', tm:'07:10'},
            {i:'mosque', t:'Fajr · on time', s:'Home (solo) · 5/5', tm:'05:18'},
          ]},
          { d:'Yesterday · Sun 17 Apr', items:[
            {i:'run', t:'Running · 20 min', s:'Medium intensity', tm:'06:30'},
            {i:'list', t:'Finish report', s:'Task · Done', tm:'14:00'},
            {i:'book', t:'Fiqh · 45 min', s:'Lecture', tm:'21:00'},
          ]},
          { d:'Sat 16 Apr', items:[
            {i:'fast', t:'Ayyam al-Bidh fast', s:'Day 2 of 3', tm:'—'},
            {i:'hand-coin', t:'Sadaqah', s:'Masjid fund', tm:'13:22'},
          ]},
        ].map((day, di) => (
          <div key={di} style={{ marginBottom: 14 }}>
            <div style={{ fontFamily: wfFont.sketch, fontSize: 16, fontWeight: 700, color: wfColors.ink, marginBottom: 6 }}>{day.d}</div>
            {day.items.map((a,i)=>(
              <WFBox key={i} padding="10px" style={{ marginBottom: 6, display:'flex', alignItems:'center', gap: 10 }}>
                <div className="rough" style={{ width: 28, height: 28, borderRadius: 6, background: wfColors.accentSoft, display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <WFIcon name={a.i} size={15} color={wfColors.accent} />
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink }}>{a.t}</div>
                  <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{a.s}</div>
                </div>
                <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{a.tm}</div>
                <WFIcon name="chevron" size={12} color={wfColors.mute} />
              </WFBox>
            ))}
          </div>
        ))}
      </WFScroll>
    </WFPhone>
  );
}

// 28. Edit log (swipe → edit)
function ScrEditLog() {
  return (
    <WFPhone label="28 · Edit log entry" activeTab="track">
      <WFTopBar title="Edit log" left={<WFIcon name="back" />} right={<WFIcon name="trash" />} />
      <WFScroll>
        <WFBox padding="12px" style={{ marginBottom: 12 }} fill={wfColors.accentSoft}>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 22, fontWeight: 700, color: wfColors.ink }}>Zuhr</div>
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>Logged today · 12:45</div>
        </WFBox>
        <WFRadio label="Prayed on time" checked={true} />
        <WFRadio label="Prayed late" />
        <div style={{ height: 10 }} />
        <WFInput label="Location" value="Masjid" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFSlider label="Khushu" value={4} min={1} max={5} unit="/5" />
        <WFInput label="Notes" value="Focused prayer after dhuhr meeting." rows={2} />
        <div style={{ display:'flex', gap: 8 }}>
          <div style={{ flex:1 }}><WFButton variant="secondary">Cancel</WFButton></div>
          <div style={{ flex:1 }}><WFButton>Save changes</WFButton></div>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 29. Insights — Weekly/Monthly
function ScrInsights() {
  return (
    <WFPhone label="29 · Insights" activeTab="insights" showFab={true}>
      <WFTopBar title="Insights" arabic="تأمّل" right={<WFIcon name="download" />} />
      <WFScroll>
        <div style={{ display:'flex', gap: 6, marginBottom: 12 }}>
          <WFPill>Day</WFPill><WFPill active>Week</WFPill><WFPill>Month</WFPill><WFPill>Year</WFPill>
        </div>
        <WFBox padding="12px" fill={wfColors.accent} style={{ marginBottom: 12, color: wfColors.cream }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end' }}>
            <div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 11, fontWeight: 700 }}>FEB 16 – FEB 22</div>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 36, fontWeight: 700, lineHeight: 1 }}>94%</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 11 }}>overall consistency</div>
            </div>
            <WFPill color={wfColors.cream}><WFIcon name="leaf" size={12} color={wfColors.cream} /> Improving</WFPill>
          </div>
          <svg width="100%" height="34" viewBox="0 0 280 34" className="rough" style={{ marginTop: 8 }}>
            {['M','T','W','T','F','S','S'].map((d,i)=>(
              <g key={i}>
                <rect x={i*40+4} y={6 + (6-i)*2} width="28" height={22-i*1.5} rx="3" fill="rgba(255,255,255,0.3)" />
                <rect x={i*40+4} y={6 + (6-i)*2 + (22-i*1.5)*0.1} width="28" height={(22-i*1.5)*0.9} rx="3" fill={wfColors.cream} />
                <text x={i*40+18} y="32" textAnchor="middle" fontFamily="Kalam" fontSize="9" fill={wfColors.cream}>{d}</text>
              </g>
            ))}
          </svg>
        </WFBox>

        <WFSection title="By category" />
        {[
          {n:'Prayers',    v:'32/35',  p:91, ic:'mosque', tone:'accent'},
          {n:'Quran',      v:'5/7 days', p:71, ic:'book', tone:'plum'},
          {n:'Dhikr',      v:'1,240',  p:88, ic:'sparkle', tone:'accent'},
          {n:'Sleep',      v:'avg 6h', p:55, ic:'moon', tone:'warn'},
          {n:'Exercise',   v:'3 sessions', p:60, ic:'run', tone:'warn'},
        ].map((c,i) => {
          const color = c.tone==='accent' ? wfColors.accent : c.tone==='plum' ? wfColors.plum : wfColors.warn;
          return (
            <WFBox key={i} padding="10px" style={{ marginBottom: 6 }}>
              <div style={{ display:'flex', alignItems:'center', gap: 10, marginBottom: 6 }}>
                <WFIcon name={c.ic} size={16} color={color} />
                <div style={{ flex:1, fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink }}>{c.n}</div>
                <div style={{ fontFamily: wfFont.sketch, fontSize: 16, color: color, fontWeight: 700 }}>{c.v}</div>
              </div>
              <div className="rough" style={{ height: 6, borderRadius: 3, background: wfColors.paper2, border: `1px solid ${wfColors.ink}` }}>
                <div style={{ height: '100%', width: `${c.p}%`, background: color, borderRadius: 3 }} />
              </div>
            </WFBox>
          );
        })}

        <WFSection title="Heatmap · April" style={{ marginTop: 12 }} />
        <WFBox padding="12px">
          <svg width="100%" height="120" viewBox="0 0 280 120" className="rough">
            {Array.from({length: 30}).map((_,i)=>{
              const r = i%7, c = Math.floor(i/7);
              const lv = [0,1,2,3,4][(i*3)%5];
              const colors = [wfColors.paper2, 'rgba(29,107,79,0.2)', 'rgba(29,107,79,0.4)', 'rgba(29,107,79,0.7)', wfColors.accent];
              return <rect key={i} x={c*38 + 6} y={r*15 + 6} width="32" height="11" rx="2" fill={colors[lv]} stroke={wfColors.ink} strokeWidth="0.6"/>;
            })}
            {['M','T','W','T','F','S','S'].map((d,i)=>(
              <text key={i} x="0" y={i*15 + 15} fontFamily="Kalam" fontSize="9" fill={wfColors.mute}>{d}</text>
            ))}
          </svg>
          <div style={{ display:'flex', justifyContent:'space-between', fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 4 }}>
            <span>Less</span>
            <span>More</span>
          </div>
        </WFBox>

        <WFBox padding="12px" fill={wfColors.paper2} style={{ marginTop: 12, borderStyle:'dashed' }}>
          <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, fontWeight: 700 }}>GENTLE REMINDER</div>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 16, color: wfColors.ink, marginTop: 4, lineHeight: 1.2 }}>
            You’ve prayed Fajr on time 6 of 7 days this week — a beautiful rhythm, mashaAllah.
          </div>
        </WFBox>
      </WFScroll>
    </WFPhone>
  );
}

Object.assign(window, { ScrLogTask, ScrLogIntention, ScrActivityLog, ScrEditLog, ScrInsights });
