// ── Screen map + App router + render ─────────────────────────────────────

const SCREEN_MAP = {
  // Auth & Onboarding
  splash:             ScrSplash,
  auth_entry:         ScrAuthEntry,
  signup:             ScrSignup,
  login:              ScrLogin,
  otp:                ScrOTP,
  forgot:             ScrForgot,
  onboard_1:          () => <ScrOnboard n={1}/>,
  onboard_2:          () => <ScrOnboard n={2}/>,
  onboard_3:          () => <ScrOnboard n={3}/>,
  onboard_ex:         ScrExcitingOnboarding,
  profile_setup:      ScrProfileSetup,
  cat_opt_in:         ScrCategoryOptIn,
  prayer_time_setup:  ScrPrayerTimeOnboarding,
  // Main tabs
  home:               ScrHome,
  track:              ScrTrack,
  insights:           ScrInsights,
  me:                 ScrMe,
  // Ibadah
  log_prayer:         ScrLogPrayer,
  log_quran:          ScrLogQuran,
  log_dhikr:          ScrLogDhikr,
  log_fast:           ScrLogFast,
  log_charity:        ScrLogCharity,
  log_other_prayer:   ScrLogOtherPrayer,
  // Knowledge + Health
  log_study:          ScrLogStudy,
  log_skill:          ScrLogSkill,
  log_fitness:        ScrLogFitness,
  log_nutrition:      ScrLogNutrition,
  log_sleep:          ScrLogSleep,
  log_fitrah:         ScrLogFitrah,
  // Time
  log_task:           ScrLogTask,
  log_intention:      ScrLogIntention,
  // History, Insights, Muhasabah
  activity_log:       ScrActivityLog,
  muhasabah:          ScrMuhasabah,
  edit_log:           ScrEditLog,
  // Empty states
  empty_ibadah:       ScrEmptyIbadah,
  empty_quran:        ScrEmptyQuran,
  empty_knowledge:    ScrEmptyKnowledge,
  empty_health:       ScrEmptyHealth,
  empty_time:         ScrEmptyTime,
  empty_insights:     ScrEmptyInsights,
  empty_history:      ScrEmptyHistory,
  // Settings
  account:            ScrAccount,
  prayer_times:       ScrPrayerTimes,
  tracking_prefs:     ScrTrackingPrefs,
  custom_list:        ScrCustomList,
  notifications:      ScrNotifications,
  privacy:            ScrPrivacy,
  delete_account:     ScrDeleteAccount,
  help:               ScrHelp,
};

const DIR_CLASS = { forward:'scr-fwd', back:'scr-back', fade:'scr-fade' };

function ScreenRouter() {
  const { screen, direction } = useApp();
  const Comp = SCREEN_MAP[screen] || ScrHome;
  return (
    <div key={screen} className={DIR_CLASS[direction] || 'scr-fwd'}
      style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      <Comp/>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <PhoneShell>
          <ScreenRouter/>
          <ThemeSheet/>
        </PhoneShell>
        <ThemeSwitcherBtn/>
      </AppProvider>
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
