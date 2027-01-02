Pod::Spec.new do |s|
  s.name           = 'MuhasabahTabFeel'
  s.version        = '1.0.0'
  s.summary        = 'A tick for each tab a finger passes'
  s.description    = 'Feels along with a finger that glides over the tab bar of the iPhone.'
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
