Pod::Spec.new do |s|
  s.name           = 'MuhasabahShortcuts'
  s.version        = '1.0.0'
  s.summary        = "A long press on the app's icon"
  s.description    = "Tells the app which of its icon's shortcuts was pressed."
  s.license        = 'UNLICENSED'
  s.author         = 'Muhasabah'
  s.homepage       = 'https://github.com/im-rizwan/muhasabah-fe'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
