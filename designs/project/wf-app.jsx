// Main app — lays out every screen on the design canvas, grouped by flow.

function App() {
  return (
    <DesignCanvas>
      {/* Header */}
      <div style={{ padding:'20px 60px 40px', maxWidth: 1400 }}>
        <div style={{ fontFamily: 'Caveat, cursive', fontSize: 56, fontWeight: 700, color: '#2a2420', lineHeight: 1, marginBottom: 10 }}>
          Muhasabah · محاسبة
        </div>
        <div style={{ fontFamily: 'Kalam, cursive', fontSize: 18, color: 'rgba(60,50,40,0.75)', lineHeight: 1.4, maxWidth: 720 }}>
          Low-fi wireframes · 45 screens · Islamic life-tracking · Deep-emerald + cream, gentle-streak mechanic.
          One decisive direction — the whole PRD on one canvas. Scroll / drag to pan, pinch to zoom.
        </div>
        <div style={{ display:'flex', gap: 8, marginTop: 14, fontFamily: 'Kalam, cursive', fontSize: 12, color: 'rgba(60,50,40,0.7)', flexWrap:'wrap' }}>
          <span style={{ padding:'3px 10px', border:'1.4px solid rgba(60,50,40,0.7)', borderRadius: 999 }}>nav: Home · Track · Insights · Me + center FAB</span>
          <span style={{ padding:'3px 10px', border:'1.4px solid rgba(60,50,40,0.7)', borderRadius: 999 }}>arabic as subtle accent</span>
          <span style={{ padding:'3px 10px', border:'1.4px solid rgba(60,50,40,0.7)', borderRadius: 999 }}>gentle streak, no shame</span>
          <span style={{ padding:'3px 10px', border:'1.4px solid rgba(60,50,40,0.7)', borderRadius: 999 }}>tap the 🎛 button top-right to tweak</span>
        </div>
      </div>

      <DCSection title="Flow 1 · Entry & Auth" subtitle="Splash → sign up / log in → OTP → forgot password" gap={56}>
        <ScrSplash />
        <ScrAuthEntry />
        <ScrSignup />
        <ScrOTP />
        <ScrForgot />
      </DCSection>

      <DCSection title="Flow 2 · Onboarding" subtitle="3-step welcome + profile setup + category opt-in" gap={56}>
        <ScrWelcome n={1} />
        <ScrWelcome n={2} />
        <ScrWelcome n={3} />
        <ScrProfile />
        <ScrCategoryOptIn />
      </DCSection>

      <DCSection title="Flow 3 · Home, Track hub & Muhasabah" subtitle="Daily emotional anchor + log-anything + end-of-day reflection" gap={56}>
        <ScrHome />
        <ScrTrack />
        <ScrLogPicker />
        <ScrMuhasabah />
      </DCSection>

      <DCSection title="Flow 4 · Ibadah logging" subtitle="Daily & other prayers, Quran, Dhikr, Fasting, Charity" gap={56}>
        <ScrLogPrayer />
        <ScrLogOtherPrayer />
        <ScrLogQuran />
        <ScrLogDhikr />
        <ScrLogFast />
        <ScrLogCharity />
      </DCSection>

      <DCSection title="Flow 5 · Knowledge & Health" subtitle="Study, skills, fitness, food, sleep, fitrah" gap={56}>
        <ScrLogStudy />
        <ScrLogSkill />
        <ScrLogFitness />
        <ScrLogNutrition />
        <ScrLogSleep />
        <ScrLogFitrah />
      </DCSection>

      <DCSection title="Flow 6 · Time & Productivity + History" subtitle="Tasks, intentions, activity log, edit, insights" gap={56}>
        <ScrLogTask />
        <ScrLogIntention />
        <ScrActivityLog />
        <ScrEditLog />
        <ScrInsights />
      </DCSection>

      <DCSection title="Flow 7 · Me, Settings & Support" subtitle="Profile, account, prayer times, tracking prefs, custom lists, notifications, privacy, delete, help" gap={56}>
        <ScrMe />
        <ScrAccount />
        <ScrPrayerTimesSettings />
        <ScrTrackingPrefs />
        <ScrCustomList />
        <ScrAddCustomItem />
        <ScrNotifications />
        <ScrPrivacy />
        <ScrDeleteAccount />
        <ScrHelp />
      </DCSection>

      <DCSection title="Flow 8 · Empty states" subtitle="First-run states for each category — warm, scripture-anchored, actionable" gap={56}>
        <ScrEmptyIbadah />
        <ScrEmptyKnowledge />
        <ScrEmptyHealth />
        <ScrEmptyTime />
      </DCSection>

      <div style={{ padding:'0 60px 80px', maxWidth: 960, display:'flex', gap: 18, alignItems:'flex-start' }}>
        <WFCallout rotate={-2} color="#d8ecd2">
          <b>Now complete</b> — all 45 screens. Added this round: category opt-in during onboarding (39), add custom dhikr/item modal (40), daily muhasabah ritual (41), and 4 category empty states (42–45).
        </WFCallout>
        <WFCallout rotate={1.5} color="#fef4a8" style={{ marginLeft: 20 }}>
          <b>System notes</b><br/>
          • single emerald accent, 4 muted tones (plum/warn/ink) to differentiate categories<br/>
          • Caveat (display) + Kalam (ui) + Patrick Hand (body) + Amiri (Arabic)<br/>
          • "gentle streak" instead of streaks — never shames
        </WFCallout>
      </div>
    </DesignCanvas>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
