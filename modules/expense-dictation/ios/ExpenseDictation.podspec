Pod::Spec.new do |s|
  s.name = 'ExpenseDictation'
  s.version = '1.0.0'
  s.summary = 'Foreground speech capture for a single Stash expense'
  s.description = s.summary
  s.author = 'Stash AI'
  s.homepage = 'https://stashai.co.uk'
  s.license = { :type => 'MIT' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.4'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Speech', 'AVFoundation'
  s.source_files = '**/*.swift'
end
