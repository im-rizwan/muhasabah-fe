// Settings + Me/Profile + Prayer times + Help screens

// 30. Me / Profile tab
function ScrMe() {
  return (
    <WFPhone label="30 · Me" activeTab="me">
      <WFTopBar title="Me" right={<WFIcon name="settings" />} />
      <WFScroll>
        <WFBox padding="14px" style={{ marginBottom: 12, display:'flex', alignItems:'center', gap: 12 }} fill={wfColors.accentSoft}>
          <div className="rough" style={{ width: 56, height: 56, borderRadius: '50%', background: wfColors.cream, border:`1.6px solid ${wfColors.ink}`, display:'flex', alignItems:'center', justifyContent:'center', fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700 }}>A</div>
          <div style={{ flex:1 }}>
            <div style={{ fontFamily: wfFont.sketch, fontSize: 22, fontWeight: 700, color: wfColors.ink, lineHeight: 1 }}>Amina</div>
            <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>Istanbul, Türkiye · 27</div>
            <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 3 }}>joined 4 Rabi' al-Awwal</div>
          </div>
          <WFIcon name="edit" size={16} color={wfColors.mute} />
        </WFBox>

        <div style={{ display:'flex', gap: 8, marginBottom: 14 }}>
          {[
            {l:'Gentle streak', v:'12', sub:'days', c:wfColors.accent},
            {l:'Total logs', v:'347', sub:'entries', c:wfColors.plum},
            {l:'Perfect days', v:'8', sub:'this month', c:wfColors.warn},
          ].map((s,i)=>(
            <WFBox key={i} padding="8px" style={{ flex:1, textAlign:'center' }}>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 24, fontWeight: 700, color: s.c, lineHeight: 1 }}>{s.v}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 9, color: wfColors.mute, fontWeight: 700 }}>{s.l}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 8, color: wfColors.mute }}>{s.sub}</div>
            </WFBox>
          ))}
        </div>

        {[
          {i:'user', l:'Account settings', s:'Name, email, location'},
          {i:'mosque', l:'Prayer times', s:'Muslim World League · Istanbul'},
          {i:'grid', l:'Tracking preferences', s:'Customize categories'},
          {i:'bell', l:'Notifications', s:'Athan + reminders'},
          {i:'shield', l:'Privacy & data', s:'Export, view, delete'},
          {i:'help', l:'Help & support', s:'FAQ, contact, glossary'},
        ].map((r,i)=>(
          <WFBox key={i} padding="12px" style={{ marginBottom: 6, display:'flex', alignItems:'center', gap: 10 }}>
            <WFIcon name={r.i} size={18} color={wfColors.ink} />
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.ink }}>{r.l}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{r.s}</div>
            </div>
            <WFIcon name="chevron" size={14} color={wfColors.mute} />
          </WFBox>
        ))}
        <div style={{ marginTop: 10, textAlign:'center', fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>
          v1.0 · Log out
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 31. Prayer times settings
function ScrPrayerTimesSettings() {
  return (
    <WFPhone label="31 · Prayer Times Settings" activeTab="me">
      <WFTopBar title="Prayer times" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 6 }}>CALCULATION METHOD</div>
        <div style={{ display:'flex', gap: 6, marginBottom: 14 }}>
          <WFPill active size="md">Automatic</WFPill>
          <WFPill size="md">Manual</WFPill>
        </div>
        <WFInput label="Method" value="Muslim World League" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFInput label="Location" value="Istanbul, Türkiye" icon="globe" right={<span style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.accent, fontWeight: 700 }}>edit</span>} />

        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginTop: 14, marginBottom: 8 }}>ADJUSTMENTS (±15 min per prayer)</div>
        {[
          {n:'Fajr', t:'05:12', adj:0},
          {n:'Zuhr', t:'12:30', adj:2},
          {n:'Asr', t:'15:42', adj:0},
          {n:'Maghrib', t:'18:54', adj:-1},
          {n:'Isha', t:'20:22', adj:0},
        ].map((p,i)=>(
          <WFBox key={i} padding="10px 12px" style={{ marginBottom: 6, display:'flex', alignItems:'center', gap: 10 }}>
            <div style={{ width: 60, fontFamily: wfFont.sketch, fontSize: 18, fontWeight: 700, color: wfColors.ink }}>{p.n}</div>
            <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute, width: 50 }}>{p.t}</div>
            <div style={{ flex:1, display:'flex', gap: 4, justifyContent:'flex-end' }}>
              <WFPill size="sm">−</WFPill>
              <span style={{ fontFamily: wfFont.hand, fontSize: 12, minWidth: 30, textAlign:'center' }}>{p.adj>=0?`+${p.adj}`:p.adj}m</span>
              <WFPill size="sm">+</WFPill>
            </div>
          </WFBox>
        ))}
        <div style={{ marginTop: 10 }}><WFButton variant="secondary" icon="clock">Refresh prayer times</WFButton></div>
        <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 8, textAlign:'center' }}>
          Last refreshed 2h ago · auto every 24h
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 32. Tracking preferences
function ScrTrackingPrefs() {
  return (
    <WFPhone label="32 · Tracking Preferences" activeTab="me">
      <WFTopBar title="Tracking" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute, marginBottom: 10 }}>
          Customize what appears in each category.
        </div>
        {[
          {c:'Ibadah', items:[
            'Prayer locations (5)','Dhikr types (8)','Fasting types (4)','Charity types (3)','Other prayer types (4)'
          ], tone:'accent'},
          {c:'Knowledge', items:[
            'Study subjects (6)','Study modes (6)','Dunya skills (3)'
          ], tone:'plum'},
          {c:'Health', items:[
            'Fitness activities (3)','Foods (12)','Fitrah practices (7)'
          ], tone:'warn'},
          {c:'Time', items:[
            'Intention types (4)'
          ], tone:'ink'},
        ].map((sec, si) => {
          const color = sec.tone==='accent'?wfColors.accent:sec.tone==='plum'?wfColors.plum:sec.tone==='warn'?wfColors.warn:wfColors.ink;
          return (
            <div key={si} style={{ marginBottom: 12 }}>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 18, fontWeight: 700, color, marginBottom: 4 }}>{sec.c}</div>
              {sec.items.map((it,i)=>(
                <WFBox key={i} padding="10px" style={{ marginBottom: 4, display:'flex', alignItems:'center' }}>
                  <div style={{ flex:1, fontFamily: wfFont.body, fontSize: 12 }}>{it}</div>
                  <WFIcon name="chevron" size={12} color={wfColors.mute} />
                </WFBox>
              ))}
            </div>
          );
        })}
        <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, textAlign:'center', marginTop: 4 }}>
          You can hide entire categories in Settings → Home
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 33. Custom-list editor (e.g. custom dhikr)
function ScrCustomList() {
  return (
    <WFPhone label="33 · Custom list editor" activeTab="me">
      <WFTopBar title="Dhikr types" left={<WFIcon name="back" />} right={<WFIcon name="plus" color={wfColors.accent} />} />
      <WFScroll>
        {[
          {n:'Subhan-Allah', ar:'سبحان الله', def:true},
          {n:'Alhamdulillah', ar:'الحمد لله', def:true},
          {n:'Allahu Akbar', ar:'الله أكبر', def:true},
          {n:'La ilaha illa Allah', ar:'لا إله إلا الله', def:true},
          {n:'Astaghfirullah', ar:'أستغفر الله', def:true},
          {n:'Morning Hisn', ar:null, def:false},
          {n:'Evening Hisn', ar:null, def:false},
          {n:'Ayatul Kursi', ar:'آية الكرسي', def:false},
        ].map((d,i)=>(
          <WFBox key={i} padding="10px 12px" style={{ marginBottom:4, display:'flex', alignItems:'center', gap: 10 }}>
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 12 }}>{d.n}</div>
              {d.ar && <WFArabic text={d.ar} size={12} muted />}
            </div>
            {d.def
              ? <WFPill color={wfColors.mute} size="sm">default</WFPill>
              : <><WFIcon name="edit" size={14} color={wfColors.mute}/><WFIcon name="trash" size={14} color={wfColors.mute}/></>
            }
          </WFBox>
        ))}
        <div style={{ marginTop: 8 }}><WFButton icon="plus" variant="secondary">Add new dhikr</WFButton></div>
      </WFScroll>
    </WFPhone>
  );
}

// 34. Notifications
function ScrNotifications() {
  return (
    <WFPhone label="34 · Notifications" activeTab="me">
      <WFTopBar title="Notifications" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFSection title="Athan" />
        {[
          {n:'Fajr', t:'05:12'}, {n:'Zuhr', t:'12:30'}, {n:'Asr', t:'15:42'}, {n:'Maghrib', t:'18:54'}, {n:'Isha', t:'20:22'},
        ].map((p,i)=>(
          <WFBox key={i} padding="10px" style={{ marginBottom: 4, display:'flex', alignItems:'center', gap: 10 }}>
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 12 }}>{p.n} · {p.t}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>Athan sound · 5 min before</div>
            </div>
            <WFToggle on={i!==3} />
          </WFBox>
        ))}
        <WFSection title="Gentle reminders" style={{ marginTop: 12 }} />
        {[
          {l:'Morning Azkar', s:'After Fajr'},
          {l:'Evening Azkar', s:'Before Maghrib'},
          {l:'Quran reminder', s:'8:00 pm'},
          {l:'Daily muhasabah', s:'Before bed · 10:30 pm'},
          {l:'Weekly reflection', s:'Sunday 9:00 pm'},
        ].map((r,i)=>(
          <WFBox key={i} padding="10px" style={{ marginBottom: 4, display:'flex', alignItems:'center' }}>
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 12 }}>{r.l}</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{r.s}</div>
            </div>
            <WFToggle on={i<3} />
          </WFBox>
        ))}
      </WFScroll>
    </WFPhone>
  );
}

function WFToggle({ on }) {
  return (
    <div className="rough" style={{
      width: 36, height: 20, borderRadius: 10,
      background: on ? wfColors.accent : wfColors.paper2,
      border: `1.4px solid ${wfColors.ink}`,
      position:'relative',
    }}>
      <div style={{
        position:'absolute', top: 1.5, left: on ? 18 : 2,
        width: 14, height: 14, borderRadius: '50%',
        background: wfColors.cream, border: `1.2px solid ${wfColors.ink}`,
      }} />
    </div>
  );
}

// 35. Privacy & data
function ScrPrivacy() {
  return (
    <WFPhone label="35 · Privacy & Data" activeTab="me">
      <WFTopBar title="Privacy & data" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFBox padding="14px" fill={wfColors.accentSoft} style={{ marginBottom: 14 }}>
          <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
            <WFIcon name="shield" size={22} color={wfColors.accent} />
            <div>
              <div style={{ fontFamily: wfFont.sketch, fontSize: 18, fontWeight: 700 }}>Your data is yours</div>
              <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>Encrypted · never sold · export any time</div>
            </div>
          </div>
        </WFBox>
        {[
          {i:'eye',      l:'View my data',      s:'See everything we store (JSON)'},
          {i:'download', l:'Download my data',  s:'Export all logs as CSV'},
          {i:'lock',     l:'Change password',   s:''},
          {i:'trash',    l:'Delete my account', s:'Permanent · requires OTP', danger:true},
        ].map((r,i)=>(
          <WFBox key={i} padding="12px" style={{ marginBottom:6, display:'flex', alignItems:'center', gap: 10 }}>
            <WFIcon name={r.i} size={18} color={r.danger ? '#a83a2a' : wfColors.ink} />
            <div style={{ flex:1 }}>
              <div style={{ fontFamily: wfFont.body, fontSize: 13, color: r.danger ? '#a83a2a' : wfColors.ink }}>{r.l}</div>
              {r.s && <div style={{ fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute }}>{r.s}</div>}
            </div>
            <WFIcon name="chevron" size={14} color={wfColors.mute} />
          </WFBox>
        ))}
      </WFScroll>
    </WFPhone>
  );
}

// 36. Delete account confirm
function ScrDeleteAccount() {
  return (
    <WFPhone label="36 · Delete account" activeTab="me">
      <WFTopBar title="Delete account" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFBox padding="14px" fill="rgba(168,58,42,0.1)" style={{ marginBottom: 14, borderColor: '#a83a2a' }}>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 20, fontWeight: 700, color: '#a83a2a' }}>This cannot be undone</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, marginTop: 4, lineHeight: 1.4 }}>
            All logs, reflections and your profile will be permanently removed. You’ll need to create a new account to return.
          </div>
        </WFBox>
        <WFInput label='Type "DELETE" to confirm' placeholder="DELETE" value="DELETE" />
        <WFInput label="Re-enter password" placeholder="••••••••" icon="lock" />
        <WFInput label="Email OTP (we’ll send a code)" placeholder="6-digit code" />
        <div style={{ marginTop: 4 }}>
          <WFButton style={{ background: '#a83a2a' }}>Delete my account permanently</WFButton>
        </div>
        <div style={{ marginTop: 8 }}><WFButton variant="secondary">Cancel</WFButton></div>
      </WFScroll>
    </WFPhone>
  );
}

// 37. Help center
function ScrHelp() {
  return (
    <WFPhone label="37 · Help & Support" activeTab="me">
      <WFTopBar title="Help" left={<WFIcon name="back" />} />
      <WFScroll>
        <div className="rough" style={{ display:'flex', alignItems:'center', gap: 8, border: `1.3px solid ${wfColors.ink}`, borderRadius: 6, padding: '8px 10px', marginBottom: 14 }}>
          <WFIcon name="search" size={14} color={wfColors.mute} />
          <span style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.mute }}>Search articles, terms…</span>
        </div>
        <WFSection title="Popular" />
        {[
          'How do I log a prayer?',
          'Changing prayer calculation method',
          'Can I backdate an entry?',
          'Glossary — Qada, Khushu, Dhikr',
          'Exporting all my data',
          'Deleting my account',
        ].map((q,i)=>(
          <WFBox key={i} padding="10px 12px" style={{ marginBottom: 4, display:'flex', alignItems:'center' }}>
            <div style={{ flex:1, fontFamily: wfFont.body, fontSize: 12 }}>{q}</div>
            <WFIcon name="chevron" size={14} color={wfColors.mute} />
          </WFBox>
        ))}
        <div style={{ height: 14 }} />
        <WFButton icon="mail">Contact support</WFButton>
        <div style={{ display:'flex', gap: 8, marginTop: 8 }}>
          <div style={{ flex:1 }}><WFButton variant="secondary">Report bug</WFButton></div>
          <div style={{ flex:1 }}><WFButton variant="secondary">Request feature</WFButton></div>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 38. Account settings (edit profile)
function ScrAccount() {
  return (
    <WFPhone label="38 · Account settings" activeTab="me">
      <WFTopBar title="Account" left={<WFIcon name="back" />} />
      <WFScroll>
        <WFInput label="Display name" value="Amina" />
        <WFInput label="Email" value="amina@example.com" right={<span style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.accent, fontWeight: 700 }}>change</span>} note="Verified" />
        <WFInput label="Age" value="27" />
        <WFInput label="City" value="Istanbul" icon="globe" />
        <WFInput label="Country" value="Türkiye" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <WFInput label="Language" value="English" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} note="More languages coming" />
        <div style={{ marginTop: 4 }}><WFButton>Save changes</WFButton></div>
      </WFScroll>
    </WFPhone>
  );
}

Object.assign(window, { ScrMe, ScrPrayerTimesSettings, ScrTrackingPrefs, ScrCustomList, ScrNotifications, ScrPrivacy, ScrDeleteAccount, ScrHelp, ScrAccount });
