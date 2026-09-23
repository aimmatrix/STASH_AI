Pod::Spec.new do |s|
  s.name           = 'PrivacyCover'
  s.version        = '1.0.0'
  s.summary        = 'Covers the app-switcher snapshot while the Face ID lock is on'
  s.description    = 'Local Expo module: shows an opaque window above everything when the app resigns active.'
  s.author         = 'Stash AI'
  s.homepage       = 'https://stashai.co.uk'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.4'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
