// Auth + Onboarding screens

// 1. Splash / Welcome entry
function ScrSplash() {
  return (
    <WFPhone label="01 · Splash" showTabBar={false} bg={wfColors.cream}>
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding: 24 }}>
        {/* Geometric Islamic-style star, hand drawn */}
        <svg width="140" height="140" viewBox="0 0 140 140" className="rough-lg">
          <g stroke={wfColors.accent} strokeWidth="1.6" fill="none">
            <circle cx="70" cy="70" r="55" />
            <polygon points="70,20 90,55 130,60 100,90 110,130 70,110 30,130 40,90 10,60 50,55" />
            <circle cx="70" cy="70" r="28" />
            <path d="M 70 42 L 70 98 M 42 70 L 98 70 M 50 50 L 90 90 M 50 90 L 90 50" />
          </g>
        </svg>
        <div style={{ fontFamily: wfFont.sketch, fontSize: 42, fontWeight: 700, color: wfColors.ink, marginTop: 24, lineHeight: 1 }}>
          Muhasabah
        </div>
        <WFArabic text="محاسبة" size={22} />
        <div style={{ fontFamily: wfFont.hand, fontSize: 13, color: wfColors.mute, marginTop: 18, textAlign: 'center', maxWidth: 220 }}>
          A lifelong companion for self-accountability
        </div>
        <div style={{ position:'absolute', bottom: 90, left: 0, right: 0, textAlign:'center', fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute }}>
          loading…
        </div>
      </div>
    </WFPhone>
  );
}

// 2. Auth entry (sign up / log in)
function ScrAuthEntry() {
  return (
    <WFPhone label="02 · Auth — Entry" showTabBar={false} bg={wfColors.cream}>
      <div style={{ flex:1, padding: '20px 24px', display:'flex', flexDirection:'column' }}>
        <div style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center' }}>
          <svg width="80" height="80" viewBox="0 0 80 80" className="rough-lg">
            <polygon points="40,8 56,30 76,34 58,50 64,72 40,60 16,72 22,50 4,34 24,30" stroke={wfColors.accent} strokeWidth="1.8" fill={wfColors.accentSoft} />
          </svg>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 32, fontWeight: 700, color: wfColors.ink, marginTop: 18 }}>
            Assalamu Alaikum
          </div>
          <WFArabic text="السَّلَامُ عَلَيْكُم" size={18} />
          <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 14, textAlign:'center', lineHeight: 1.4 }}>
            Track your Ibadah, knowledge,<br/>health, and time — with mercy.
          </div>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap: 10 }}>
          <WFButton icon="mail">Sign up with Email</WFButton>
          <WFButton variant="secondary">I already have an account</WFButton>
          <div style={{ textAlign:'center', fontFamily: wfFont.hand, fontSize: 10, color: wfColors.mute, marginTop: 6 }}>
            By continuing you agree to our Terms &amp; Privacy
          </div>
        </div>
      </div>
    </WFPhone>
  );
}

// 3. Sign up form
function ScrSignup() {
  return (
    <WFPhone label="03 · Sign Up" showTabBar={false}>
      <WFTopBar title="Create account" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute, marginBottom: 14 }}>
          We’ll send a verification code to your email.
        </div>
        <WFInput label="Email" placeholder="you@example.com" icon="mail" />
        <WFInput label="Password" placeholder="••••••••" icon="lock" right={<WFIcon name="eye" size={15} color={wfColors.mute} />} note="At least 8 characters, with a number" />
        <WFInput label="Confirm password" placeholder="••••••••" icon="lock" />
        <div style={{ marginTop: 8 }}>
          <WFCheck label="I agree to the Terms & Privacy Policy" checked={true} />
        </div>
        <div style={{ marginTop: 10 }}>
          <WFButton>Create Account</WFButton>
        </div>
        <div style={{ textAlign:'center', fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute, marginTop: 18 }}>
          Already have an account? <span style={{ color: wfColors.accent, fontWeight: 700 }}>Log in</span>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 4. OTP
function ScrOTP() {
  return (
    <WFPhone label="04 · Verify email (OTP)" showTabBar={false}>
      <WFTopBar title="Verify email" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.ink, lineHeight: 1.4, marginBottom: 18 }}>
          We sent a 6-digit code to <b>you@example.com</b>. Enter it below.
        </div>
        <div style={{ display:'flex', gap: 6, justifyContent:'space-between', marginBottom: 16 }}>
          {['4','7','3','•','•','•'].map((c,i)=>(
            <div key={i} className="rough" style={{
              flex:1, height: 46, borderRadius: 6,
              border: `1.6px solid ${i<3 ? wfColors.accent : wfColors.ink}`,
              background: i<3 ? wfColors.accentSoft : wfColors.cream,
              display:'flex', alignItems:'center', justifyContent:'center',
              fontFamily: wfFont.sketch, fontSize: 26, fontWeight: 700,
              color: i<3 ? wfColors.ink : wfColors.mute2,
            }}>{c}</div>
          ))}
        </div>
        <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, textAlign:'center', marginBottom: 18 }}>
          Code expires in 1:47 · <span style={{ color: wfColors.accent, fontWeight: 700 }}>Resend</span>
        </div>
        <WFButton>Verify</WFButton>
      </WFScroll>
    </WFPhone>
  );
}

// 5. Forgot password
function ScrForgot() {
  return (
    <WFPhone label="05 · Forgot password" showTabBar={false}>
      <WFTopBar title="Reset password" left={<WFIcon name="back" />} />
      <WFScroll>
        <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.ink, lineHeight: 1.4, marginBottom: 14 }}>
          Enter the email tied to your account. We’ll send a 6-digit reset code.
        </div>
        <WFInput label="Email" placeholder="you@example.com" icon="mail" value="amina@example.com" />
        <WFButton icon="mail">Send reset code</WFButton>
        <div style={{ marginTop: 24, padding: 12, background: wfColors.accentSoft, borderRadius: 6, border: `1px dashed ${wfColors.accent}` }} className="rough">
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.ink, fontWeight: 700 }}>Next</div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, marginTop: 4 }}>
            Enter OTP → set new password → re-log in on all devices.
          </div>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

// 6-8. Welcome screens
function ScrWelcome({ n }) {
  const screens = [
    {
      title: 'Assalamu Alaikum', arabic: 'السَّلَامُ عَلَيْكُم',
      body: 'Welcome to Muhasabah — your lifelong companion for self-accountability. Track Ibadah, knowledge, health, and time. Grow consistently in Deen and Dunya.',
      visual: 'star',
    },
    {
      title: 'Your data is private', arabic: null,
      body: 'Your data is secure in the cloud and will never be sold to third parties. You can export or delete it anytime.',
      visual: 'shield',
    },
    {
      title: 'Let’s get started', arabic: null,
      body: 'Set up your profile in the next few steps, and you’ll be ready to begin tracking what matters most.',
      visual: 'path',
    },
  ];
  const s = screens[n-1];
  return (
    <WFPhone label={`0${5+n} · Welcome ${n}/3`} showTabBar={false} bg={wfColors.cream}>
      <WFTopBar left={n>1 ? <WFIcon name="back" /> : <span/>} title="" right={n<3 ? <span style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute }}>Skip</span> : <span/>} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', padding: '0 28px' }}>
        <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <WelcomeVisual kind={s.visual} />
        </div>
        <div style={{ textAlign:'center', paddingBottom: 12 }}>
          <div style={{ fontFamily: wfFont.sketch, fontSize: 28, fontWeight: 700, color: wfColors.ink, lineHeight: 1.1 }}>{s.title}</div>
          {s.arabic && <WFArabic text={s.arabic} size={18} />}
          <div style={{ fontFamily: wfFont.body, fontSize: 13, color: wfColors.mute, marginTop: 10, lineHeight: 1.4 }}>
            {s.body}
          </div>
        </div>
        <div style={{ display:'flex', justifyContent:'center', gap: 6, marginBottom: 14 }}>
          {[1,2,3].map(i => (
            <div key={i} className="rough" style={{
              width: i===n ? 20 : 8, height: 8, borderRadius: 4,
              background: i===n ? wfColors.accent : wfColors.mute2,
            }}/>
          ))}
        </div>
        <div style={{ paddingBottom: 20 }}>
          <WFButton>{n<3 ? 'Next' : 'Continue to Profile Setup'}</WFButton>
        </div>
      </div>
    </WFPhone>
  );
}

function WelcomeVisual({ kind }) {
  if (kind === 'star') {
    return (
      <svg width="170" height="170" viewBox="0 0 170 170" className="rough-lg">
        <g stroke={wfColors.accent} strokeWidth="1.6" fill="none">
          <circle cx="85" cy="85" r="66" />
          <polygon points="85,25 109,72 160,77 122,110 132,160 85,132 38,160 48,110 10,77 61,72" />
          <polygon points="85,50 98,76 125,79 105,97 110,124 85,111 60,124 65,97 45,79 72,76" fill={wfColors.accentSoft} />
        </g>
      </svg>
    );
  }
  if (kind === 'shield') {
    return (
      <svg width="150" height="170" viewBox="0 0 150 170" className="rough-lg">
        <path d="M 75 10 L 135 32 L 135 85 Q 135 135 75 160 Q 15 135 15 85 L 15 32 Z"
          stroke={wfColors.accent} strokeWidth="1.8" fill={wfColors.accentSoft} />
        <path d="M 45 85 L 67 107 L 110 60" stroke={wfColors.ink} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="200" height="170" viewBox="0 0 200 170" className="rough-lg">
      <path d="M 20 150 Q 60 100 100 120 Q 140 140 180 80" stroke={wfColors.accent} strokeWidth="2" fill="none" strokeDasharray="5 4" />
      <circle cx="20" cy="150" r="6" fill={wfColors.ink} />
      <polygon points="180,80 170,85 175,72" fill={wfColors.accent} />
      <circle cx="180" cy="80" r="10" stroke={wfColors.accent} fill={wfColors.cream} strokeWidth="1.6" />
      {/* person */}
      <circle cx="20" cy="130" r="7" stroke={wfColors.ink} strokeWidth="1.4" fill="none" />
      <path d="M 20 137 L 20 150 M 20 142 L 12 146 M 20 142 L 28 146 M 20 150 L 15 160 M 20 150 L 25 160" stroke={wfColors.ink} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// 9. Profile setup
function ScrProfile() {
  return (
    <WFPhone label="09 · Profile Setup" showTabBar={false}>
      <WFTopBar title="About you" left={<WFIcon name="back" />} subtitle="Step 1 of 1" />
      <WFScroll>
        <div style={{ fontFamily: wfFont.hand, fontSize: 12, color: wfColors.mute, marginBottom: 14 }}>
          Help us personalise Muhasabah. All fields required.
        </div>
        <WFInput label="What should we call you?" placeholder="Enter your name" value="Amina" note="2–50 letters, spaces or hyphens" />
        <WFInput label="How old are you?" placeholder="Age" value="27" />
        <WFInput label="City" placeholder="Start typing a city…" value="Istanbul" icon="globe" />
        <WFInput label="Country" placeholder="Select country" value="Türkiye" right={<WFIcon name="chevron-down" size={14} color={wfColors.mute} />} />
        <div style={{ marginTop: 10 }}>
          <WFButton>Complete profile</WFButton>
        </div>
        <div style={{ marginTop: 18, padding: 12, background: wfColors.paper2, borderRadius: 6 }} className="rough">
          <div style={{ fontFamily: wfFont.hand, fontSize: 11, color: wfColors.mute, fontWeight: 700, marginBottom: 4 }}>
            Why we ask
          </div>
          <div style={{ fontFamily: wfFont.body, fontSize: 12, color: wfColors.ink, lineHeight: 1.4 }}>
            City + country let us fetch accurate prayer times. Nothing is shared.
          </div>
        </div>
      </WFScroll>
    </WFPhone>
  );
}

Object.assign(window, { ScrSplash, ScrAuthEntry, ScrSignup, ScrOTP, ScrForgot, ScrWelcome, ScrProfile });
