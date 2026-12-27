Pod::Spec.new do |s|
  s.name           = 'MuhasabahPause'
  s.version        = '1.0.0'
  s.summary        = 'A short pause before apps someone chose'
  s.description    = 'Asks for Screen Time, keeps what was chosen, and puts a page before those apps.'
  s.license        = 'UNLICENSED'
  s.author         = 'Muhasabah'
  s.homepage       = 'https://github.com/im-rizwan/muhasabah-fe'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'FamilyControls', 'ManagedSettings', 'DeviceActivity'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  # Extensions/ belongs to targets of its own (plugins/with-pause-iphone.js), and Tests/ to the lab
  s.source_files = '*.swift', 'Shared/*.swift'
end
