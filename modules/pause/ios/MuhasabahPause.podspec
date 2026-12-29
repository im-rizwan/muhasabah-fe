require 'json'

# Apple's Screen Time is only in a build made with it (plugins/with-pause-iphone.js): it needs a permission that
# Apple gives to paid accounts, and nothing of it may be in an app that is signed without
properties = JSON.parse(File.read(File.join(Pod::Config.instance.installation_root, 'Podfile.properties.json'))) rescue {}
screen_time = properties['pause.screenTime'] == 'true'

Pod::Spec.new do |s|
  s.name           = 'MuhasabahPause'
  s.version        = '1.0.0'
  s.summary        = 'Screen time: a question before apps that someone chose'
  s.description    = 'Puts a page before the apps someone chose: through an automation in Shortcuts, or with Screen Time.'
  s.license        = 'UNLICENSED'
  s.author         = 'Muhasabah'
  s.homepage       = 'https://github.com/im-rizwan/muhasabah-fe'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'FamilyControls', 'ManagedSettings', 'DeviceActivity' if screen_time

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_ACTIVE_COMPILATION_CONDITIONS' => screen_time ? '$(inherited) PAUSE_SCREEN_TIME' : '$(inherited)'
  }
  # App/ and Extensions/ belong to targets of their own (plugins/with-pause-iphone.js), and Tests/ to the lab
  s.source_files = ['*.swift', 'Shortcut/*.swift', 'Shared/PauseRules.swift'] + (screen_time ? ['ScreenTime/*.swift', 'Shared/PauseShelf.swift', 'Shared/PauseShields.swift'] : [])
end
