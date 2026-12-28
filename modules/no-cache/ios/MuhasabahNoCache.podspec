Pod::Spec.new do |s|
  s.name           = 'MuhasabahNoCache'
  s.version        = '1.0.0'
  s.summary        = "Nothing from the internet is kept in a file"
  s.description    = "Switches off the iPhone's own store of answers from the internet."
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
