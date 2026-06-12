Pod::Spec.new do |s|
  s.name           = 'StoryShare'
  s.version        = '1.0.0'
  s.summary        = 'Pasteboard + URL-scheme story sharing (Instagram Stories, Snapchat Creative Kit)'
  s.description    = 'Local Expo module: writes image data to UIPasteboard with app-specific keys and opens the target app scheme.'
  s.author         = 'Stash AI'
  s.homepage       = 'https://stash.astraai.co.uk'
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
