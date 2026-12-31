# A project with nothing in it but the presses (UITests.swift). xcodeproj comes with CocoaPods.
require 'xcodeproj'
dir = File.expand_path(__dir__)
project = Xcodeproj::Project.new("#{dir}/Presses.xcodeproj")
target = project.new_target(:ui_test_bundle, 'Presses', :ios, '16.0')
target.add_file_references([project.main_group.new_file("#{dir}/UITests.swift"), project.main_group.new_file("#{dir}/Thumb.m")])
target.build_configurations.each do |c|
  c.build_settings.merge!('PRODUCT_BUNDLE_IDENTIFIER' => 'com.muhasabah.lab.presses', 'GENERATE_INFOPLIST_FILE' => 'YES', 'SWIFT_VERSION' => '5.0', 'SWIFT_OBJC_BRIDGING_HEADER' => "#{dir}/Thumb.h", 'CLANG_ENABLE_OBJC_ARC' => 'YES', 'CODE_SIGNING_ALLOWED' => 'NO', 'TARGETED_DEVICE_FAMILY' => '1')
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(target)
scheme.add_test_target(target)
scheme.save_as(project.path, 'Presses')
