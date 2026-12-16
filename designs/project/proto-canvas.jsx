// ── Mock provider + canvas phone bezel + full layout ─────────────────────

// Mock AppContext value — no-op navigation, static data
const MOCK_LOGS = [
  { id:1, cat:'prayer', icon:'mosque', title:'Fajr · Prayed on time', sub:'Masjid · Khushu 4/5', time:'05:18', color:'#0ea5e9' },
  { id:2, cat:'quran',  icon:'book',   title:'Al-Mulk · Recitation',  sub:'30 verses · Juzz 29', time:'06:02', color:'#0ea5e9' },
  { id:3, cat:'dhikr',  icon:'dhikr',  title:'Morning Azkar',         sub:'100× Subhan-Allah',   time:'07:10', color:'#0ea5e9' },
  { id:4, cat:'prayer', icon:'mosque', title:'Zuhr · Prayed on time', sub:'Masjid · Khushu 3/5', time:'12:45', color:'#0ea5e9' },
];

function MockProvider({ children, screen='home', activeTab='home', prayerStatus, showLogSheet=false }) {
  const ps = prayerStatus || { Fajr:'on_time', Zuhr:'on_time', Asr:null, Maghrib:null, Isha:null };
  const ctx = {
    screen,
    navigate: ()=>{}, goBack: ()=>{}, direction:'forward',
    user: { name:'Amina', city:'Istanbul', country:'Türkiye', age:27 },
    prayerStatus: ps, logPrayer: ()=>{},
    logs: MOCK_LOGS, setLogs: ()=>{},
    showLogSheet, setShowLogSheet: ()=>{},
    activeTab, switchTab: ()=>{},
    toast: null, showToast: ()=>{},
    logCtx: {}, setLogCtx: ()=>{},
  };
  return <AppContext.Provider value={ctx}>{children}</AppContext.Provider>;
}

// ── Canvas phone bezel ─────────────────────────────────────────────────────
// Renders any screen component at 390×844 inside a phone frame, no scaling
function CanvasPhone({ label, children, bg='#ffffff' }) {
  return (
    <div style={{ position:'relative', flexShrink:0 }}>
      <div className="artboard-label">{label}</div>
      {/* Outer bezel */}
      <div style={{
        width:390+16, height:844+16, padding:8,
        background:'#1c1c1e',
        borderRadius:52,
        boxShadow:`
          inset 0 0 0 1px rgba(255,255,255,0.08),
          0 0 0 1px rgba(255,255,255,0.04),
          0 32px 80px rgba(0,0,0,0.8),
          0 12px 24px rgba(0,0,0,0.5)
        `,
      }}>
        {/* Screen */}
        <div style={{
          width:390, height:844, borderRadius:44,
          overflow:'hidden', position:'relative', background:bg,
        }}>
          {children}
        </div>
      </div>
    </div>
  );
}

// Shorthand: wrap screen in mock provider + phone
function S({ label, screen, comp: Comp, activeTab='home', prayerStatus, showLogSheet=false, bg }) {
  return (
    <CanvasPhone label={label} bg={bg}>
      <MockProvider screen={screen} activeTab={activeTab} prayerStatus={prayerStatus} showLogSheet={showLogSheet}>
        <div style={{position:'relative',width:390,height:844,overflow:'hidden',display:'flex',flexDirection:'column'}}>
          <Comp/>
        </div>
      </MockProvider>
    </CanvasPhone>
  );
}

// ── Section row wrapper ────────────────────────────────────────────────────
function Row({ title, subtitle, children }) {
  return (
    <DCSection title={title} subtitle={subtitle} gap={40}>
      {children}
    </DCSection>
  );
}

// ── Full canvas app ────────────────────────────────────────────────────────
function CanvasApp() {
  return (
    <DesignCanvas>
      {/* Header */}
      <div style={{ padding:'24px 60px 48px', maxWidth:1400 }}>
        <div style={{ display:'flex', alignItems:'baseline', gap:16, marginBottom:8 }}>
          <div style={{ fontFamily:'Plus Jakarta Sans', fontSize:48, fontWeight:800, color:'#ffffff', letterSpacing:-1.5, lineHeight:1 }}>
            Muhasabah
          </div>
          <div style={{ fontFamily:'Amiri,serif', fontSize:28, color:'rgba(255,255,255,0.35)' }}>محاسبة</div>
        </div>
        <div style={{ fontFamily:'Plus Jakarta Sans', fontSize:16, color:'rgba(255,255,255,0.45)', lineHeight:1.6, maxWidth:700 }}>
          Hi-fi screen canvas · 54 screens · Ocean blue + pure white · Pinch or scroll to zoom · Drag to pan
        </div>
        <div style={{ display:'flex', gap:8, marginTop:14, flexWrap:'wrap' }}>
          {[
            'Auth & onboarding','Home · Track · Insights','Ibadah logging',
            'Knowledge & Health','Time & Productivity','Settings & Me','Empty states',
          ].map(t=>(
            <span key={t} style={{
              padding:'4px 12px', borderRadius:999, border:'1px solid rgba(14,165,233,0.4)',
              color:'rgba(14,165,233,0.8)', fontSize:12, fontWeight:600,
            }}>{t}</span>
          ))}
        </div>
      </div>

      {/* ── Flow 1 · Auth ─────────────────────────────────────────────── */}
      <Row title="01 · Auth & Entry" subtitle="Splash → auth options → sign up → OTP → login → forgot password">
        <S label="01 · Splash"        screen="splash"     comp={ScrSplash}     bg="#0369a1"/>
        <S label="02 · Auth entry"    screen="auth_entry" comp={ScrAuthEntry}  bg="#0369a1"/>
        <S label="03 · Sign up"       screen="signup"     comp={ScrSignup}/>
        <S label="04 · Login"         screen="login"      comp={ScrLogin}/>
        <S label="05 · Verify OTP"    screen="otp"        comp={ScrOTP}/>
        <S label="06 · Forgot password" screen="forgot"   comp={ScrForgot}/>
      </Row>

      {/* ── Flow 2 · Onboarding ─────────────────────────────────────── */}
      <Row title="02 · Onboarding" subtitle="3-step welcome → profile setup → category opt-in → prayer time setup">
        <S label="07 · Welcome 1"         screen="onboard_1"         comp={()=><ScrOnboard n={1}/>} bg="#0369a1"/>
        <S label="08 · Welcome 2"         screen="onboard_2"         comp={()=><ScrOnboard n={2}/>}/>
        <S label="09 · Welcome 3"         screen="onboard_3"         comp={()=><ScrOnboard n={3}/>}/>
        <S label="10 · Profile setup"     screen="profile_setup"     comp={ScrProfileSetup}/>
        <S label="11 · Category opt-in"   screen="cat_opt_in"        comp={ScrCategoryOptIn}/>
        <S label="12 · Prayer time setup" screen="prayer_time_setup" comp={ScrPrayerTimeOnboarding}/>
      </Row>

      {/* ── Flow 3 · Main tabs ──────────────────────────────────────── */}
      <Row title="03 · Main tabs" subtitle="Home · Track hub · Insights · Me / Profile">
        <S label="13 · Home"     screen="home"     comp={ScrHome}     activeTab="home"/>
        <S label="14 · Track"    screen="track"    comp={ScrTrack}    activeTab="track"/>
        <S label="15 · Insights" screen="insights" comp={ScrInsights} activeTab="insights"/>
        <S label="16 · Me"       screen="me"       comp={ScrMe}       activeTab="me"/>
      </Row>

      {/* ── Flow 4 · Ibadah ─────────────────────────────────────────── */}
      <Row title="04 · Ibadah logging" subtitle="5 daily prayers · other prayers · Quran · Dhikr · Fasting · Charity">
        <S label="17 · Log prayer"       screen="log_prayer"       comp={ScrLogPrayer}/>
        <S label="18 · Other prayer"     screen="log_other_prayer" comp={ScrLogOtherPrayer}/>
        <S label="19 · Log Quran"        screen="log_quran"        comp={ScrLogQuran}/>
        <S label="20 · Log Dhikr"        screen="log_dhikr"        comp={ScrLogDhikr}/>
        <S label="21 · Log Fast"         screen="log_fast"         comp={ScrLogFast}/>
        <S label="22 · Log Charity"      screen="log_charity"      comp={ScrLogCharity}/>
      </Row>

      {/* ── Flow 5 · Knowledge + Health ─────────────────────────────── */}
      <Row title="05 · Knowledge & Health" subtitle="Islamic study · Dunya skill · Fitness · Nutrition · Sleep · Fitrah">
        <S label="23 · Islamic study" screen="log_study"     comp={ScrLogStudy}/>
        <S label="24 · Dunya skill"   screen="log_skill"     comp={ScrLogSkill}/>
        <S label="25 · Fitness"       screen="log_fitness"   comp={ScrLogFitness}/>
        <S label="26 · Nutrition"     screen="log_nutrition" comp={ScrLogNutrition}/>
        <S label="27 · Sleep"         screen="log_sleep"     comp={ScrLogSleep}/>
        <S label="28 · Fitrah"        screen="log_fitrah"    comp={ScrLogFitrah}/>
      </Row>

      {/* ── Flow 6 · Time & Productivity ────────────────────────────── */}
      <Row title="06 · Time & Productivity" subtitle="Daily task · Intention · Muhasabah ritual · Activity log · Edit log">
        <S label="29 · Daily task"     screen="log_task"      comp={ScrLogTask}/>
        <S label="30 · Intention"      screen="log_intention" comp={ScrLogIntention}/>
        <S label="31 · Muhasabah"      screen="muhasabah"     comp={ScrMuhasabah}/>
        <S label="32 · Activity log"   screen="activity_log"  comp={ScrActivityLog}/>
        <S label="33 · Edit log"       screen="edit_log"      comp={ScrEditLog}/>
      </Row>

      {/* ── Flow 7 · Settings ───────────────────────────────────────── */}
      <Row title="07 · Settings & Me" subtitle="Account · Prayer times · Tracking prefs · Custom list · Notifications · Privacy · Delete · Help">
        <S label="34 · Account"          screen="account"        comp={ScrAccount}/>
        <S label="35 · Prayer times"     screen="prayer_times"   comp={ScrPrayerTimes}/>
        <S label="36 · Tracking prefs"   screen="tracking_prefs" comp={ScrTrackingPrefs}/>
        <S label="37 · Custom list"      screen="custom_list"    comp={ScrCustomList}/>
        <S label="38 · Notifications"    screen="notifications"  comp={ScrNotifications}/>
        <S label="39 · Privacy & data"   screen="privacy"        comp={ScrPrivacy}/>
        <S label="40 · Delete account"   screen="delete_account" comp={ScrDeleteAccount}/>
        <S label="41 · Help & support"   screen="help"           comp={ScrHelp}/>
      </Row>

      {/* ── Flow 8 · Empty states ───────────────────────────────────── */}
      <Row title="08 · Empty states" subtitle="First-run state for each category — scripture-anchored, warm, actionable">
        <S label="42 · Empty · Ibadah"    screen="empty_ibadah"    comp={ScrEmptyIbadah}/>
        <S label="43 · Empty · Quran"     screen="empty_quran"     comp={ScrEmptyQuran}/>
        <S label="44 · Empty · Knowledge" screen="empty_knowledge" comp={ScrEmptyKnowledge}/>
        <S label="45 · Empty · Health"    screen="empty_health"    comp={ScrEmptyHealth}/>
        <S label="46 · Empty · Time"      screen="empty_time"      comp={ScrEmptyTime}/>
        <S label="47 · Empty · Insights"  screen="empty_insights"  comp={ScrEmptyInsights}/>
        <S label="48 · Empty · History"   screen="empty_history"   comp={ScrEmptyHistory}/>
      </Row>

      {/* Footer note */}
      <div style={{ padding:'0 60px 80px' }}>
        <div style={{
          display:'inline-flex', gap:10, padding:'14px 20px', borderRadius:14,
          background:'rgba(14,165,233,0.08)', border:'1px solid rgba(14,165,233,0.2)',
          fontFamily:'Plus Jakarta Sans', fontSize:13, color:'rgba(255,255,255,0.4)', lineHeight:1.5,
        }}>
          <span>48 screens shown.</span>
          <span>·</span>
          <span>Open <b style={{color:'rgba(14,165,233,0.7)'}}>proto.html</b> to interact with the full clickable prototype.</span>
        </div>
      </div>
    </DesignCanvas>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<CanvasApp/>);
