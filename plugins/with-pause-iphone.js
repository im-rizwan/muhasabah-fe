// The pause on an iPhone (docs/PAUSE.md, "The iPhone"). Always: our action for Apple's Shortcuts app.
// With `screenTime` on: the four small parts that an iPhone runs apart from the app, the page before an app,
// its buttons, the watch over the day, and the picture of the phone's use. Each is a target of its own in the
// Xcode project, written anew on every prebuild from modules/pause/ios.
//
// Nothing here asks Apple for anything. "Family Controls" needs a paid account to be tried, and has to be
// granted by Apple for the app and for each of these four before a release.
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withEntitlementsPlist, withPodfileProperties, withXcodeProject } = require('expo/config-plugins');

const FROM = 'modules/pause/ios';
const SHARED = ['PauseRules.swift', 'PauseShelf.swift', 'PauseShields.swift'];
const OLDEST = '16.4';

const PARTS = [
  { name: 'MuhasabahPausePage', id: 'pausepage', source: 'Page.swift', point: 'com.apple.ManagedSettingsUI.shield-configuration-service', main: 'Page', shared: true, mark: true, frameworks: ['ManagedSettings', 'ManagedSettingsUI', 'DeviceActivity', 'FamilyControls'] },
  { name: 'MuhasabahPauseButtons', id: 'pausebuttons', source: 'Buttons.swift', point: 'com.apple.ManagedSettings.shield-action-service', main: 'Buttons', shared: true, frameworks: ['ManagedSettings', 'DeviceActivity', 'FamilyControls'] },
  { name: 'MuhasabahPauseMonitor', id: 'pausemonitor', source: 'Monitor.swift', point: 'com.apple.deviceactivity.monitor-extension', main: 'Monitor', shared: true, frameworks: ['ManagedSettings', 'DeviceActivity', 'FamilyControls'] },
  // Apple's newer kind of extension: it draws inside our own page
  { name: 'MuhasabahPauseReport', id: 'pausereport', source: 'Report.swift', point: 'com.apple.deviceactivityui.report-extension', kit: true, shared: false, frameworks: ['DeviceActivity', 'SwiftUI'] },
];

// Each part has its own copy, under a name of its own: CocoaPods can't tell two files of one name apart
const copyOf = (part, file) => `${part.name}-${file}`;

const groupOf = (bundleId) => `group.${bundleId}`;

function info(part, config) {
  const entry = part.kit
    ? `<key>EXAppExtensionAttributes</key><dict><key>EXExtensionPointIdentifier</key><string>${part.point}</string></dict>`
    : `<key>NSExtension</key><dict><key>NSExtensionPointIdentifier</key><string>${part.point}</string><key>NSExtensionPrincipalClass</key><string>$(PRODUCT_MODULE_NAME).${part.main}</string></dict>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleDisplayName</key><string>${config.name}</string>
<key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
<key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
<key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
<key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
<key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
<key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
${entry}
</dict></plist>
`;
}

// The report's own part gets no app group: it has nothing to read from ours, and may give nothing out
function rights(part, bundleId) {
  const group = part.shared ? `<key>com.apple.security.application-groups</key><array><string>${groupOf(bundleId)}</string></array>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>com.apple.developer.family-controls</key><true/>${group}</dict></plist>
`;
}

function writeParts(config, root, ios) {
  const bundleId = config.ios.bundleIdentifier;
  const shared = path.join(root, FROM, 'Shared');
  if (!fs.readFileSync(path.join(shared, 'PauseShelf.swift'), 'utf8').includes(`"${groupOf(bundleId)}"`)) throw new Error(`PauseShelf.swift names another app group than ${groupOf(bundleId)}`);
  for (const part of PARTS) {
    const to = path.join(ios, part.name);
    fs.mkdirSync(to, { recursive: true });
    fs.copyFileSync(path.join(root, FROM, 'Extensions', part.name, part.source), path.join(to, part.source));
    if (part.shared) for (const file of SHARED) fs.copyFileSync(path.join(shared, file), path.join(to, copyOf(part, file)));
    if (part.mark) fs.copyFileSync(path.join(root, FROM, 'PauseMark.png'), path.join(to, 'PauseMark.png'));
    fs.writeFileSync(path.join(to, 'Info.plist'), info(part, config));
    fs.writeFileSync(path.join(to, `${part.name}.entitlements`), rights(part, bundleId));
  }
}

function addParts(project, config) {
  const bundleId = config.ios.bundleIdentifier;
  const objects = project.hash.project.objects;
  if (PARTS.some((part) => project.pbxTargetByName(part.name))) return;
  // Without these two there, the library leaves out what the app waits for
  objects.PBXTargetDependency ??= {};
  objects.PBXContainerItemProxy ??= {};
  for (const part of PARTS) {
    const files = [part.source, ...(part.shared ? SHARED.map((file) => copyOf(part, file)) : [])];
    const group = project.addPbxGroup([...files, ...(part.mark ? ['PauseMark.png'] : [])], part.name, part.name);
    const mainGroup = project.getFirstProject().firstProject.mainGroup;
    project.addToPbxGroup(group.uuid, mainGroup);
    const target = project.addTarget(part.name, 'app_extension', part.name, `${bundleId}.${part.id}`);
    project.addBuildPhase(files, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
    project.addBuildPhase(part.mark ? ['PauseMark.png'] : [], 'PBXResourcesBuildPhase', 'Resources', target.uuid);
    if (part.kit) asKitExtension(objects, target);
    settings(objects, target, part, config);
  }
  embed(project, objects);
}

/** A type the library doesn't know. */
function asKitExtension(objects, target) {
  target.pbxNativeTarget.productType = '"com.apple.product-type.extensionkit-extension"';
  const product = objects.PBXFileReference[target.pbxNativeTarget.productReference];
  product.explicitFileType = '"wrapper.extensionkit-extension"';
}

/**
 * The library makes a "Copy Files" step for every part and puts all of them into
 * the first. Here it's one step for each place: PlugIns, and Extensions for the newer kind.
 */
function embed(project, objects) {
  const app = objects.PBXNativeTarget[project.getFirstTarget().uuid];
  const steps = app.buildPhases.filter((p) => p.comment === 'Copy Files' && objects.PBXCopyFilesBuildPhase[p.value]);
  const isPart = (f, kit) => PARTS.some((p) => !!p.kit === kit && (f.comment ?? '').includes(`${p.name}.appex`));
  const files = steps.flatMap((p) => objects.PBXCopyFilesBuildPhase[p.value].files);
  const [plugIns, extensions, ...rest] = steps;
  const fill = (step, name, kit, place) => {
    step.comment = name;
    Object.assign(objects.PBXCopyFilesBuildPhase[step.value], { name: `"${name}"`, files: files.filter((f) => isPart(f, kit)), ...place });
    objects.PBXCopyFilesBuildPhase[`${step.value}_comment`] = name;
  };
  fill(plugIns, 'Embed App Extensions', false, { dstPath: '""', dstSubfolderSpec: 13 });
  fill(extensions, 'Embed ExtensionKit Extensions', true, { dstPath: '"$(EXTENSIONS_FOLDER_PATH)"', dstSubfolderSpec: 16 });
  for (const step of rest) {
    delete objects.PBXCopyFilesBuildPhase[step.value];
    delete objects.PBXCopyFilesBuildPhase[`${step.value}_comment`];
  }
  app.buildPhases = app.buildPhases.filter((p) => !rest.includes(p));
}

function settings(objects, target, part, config) {
  const list = objects.XCConfigurationList[target.pbxNativeTarget.buildConfigurationList];
  for (const { value } of list.buildConfigurations) {
    const build = objects.XCBuildConfiguration[value].buildSettings;
    Object.assign(build, {
      CODE_SIGN_ENTITLEMENTS: `${part.name}/${part.name}.entitlements`,
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: config.ios?.buildNumber ?? '1',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${part.name}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: OLDEST,
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      MARKETING_VERSION: config.version ?? '1.0.0',
      PRODUCT_BUNDLE_IDENTIFIER: `${config.ios.bundleIdentifier}.${part.id}`,
      PRODUCT_NAME: '"$(TARGET_NAME)"',
      SKIP_INSTALL: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"',
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      ENABLE_USER_SCRIPT_SANDBOXING: 'NO',
    });
  }
}

/** Our action in Shortcuts. iOS finds actions only in the app itself, so the file is copied into it. */
const ACTION = 'PauseIntent.swift';
function withAction(config) {
  config = withDangerousMod(config, ['ios', (mod) => {
    const { projectRoot, platformProjectRoot, projectName } = mod.modRequest;
    fs.copyFileSync(path.join(projectRoot, FROM, 'App', ACTION), path.join(platformProjectRoot, projectName, ACTION));
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    const { projectName } = mod.modRequest;
    const filepath = `${projectName}/${ACTION}`;
    if (!mod.modResults.hasFile(filepath)) IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: projectName, project: mod.modResults });
    return mod;
  });
}

function withScreenTime(config) {
  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults['com.apple.developer.family-controls'] = true;
    const groups = (mod.modResults['com.apple.security.application-groups'] ??= []);
    const ours = groupOf(config.ios.bundleIdentifier);
    if (!groups.includes(ours)) groups.push(ours);
    return mod;
  });
  config = withDangerousMod(config, ['ios', (mod) => {
    writeParts(mod, mod.modRequest.projectRoot, mod.modRequest.platformProjectRoot);
    return mod;
  }]);
  return withXcodeProject(config, (mod) => {
    addParts(mod.modResults, mod);
    return mod;
  });
}

/**
 * `screenTime` is the one switch. Off: no entitlement, no extension, and nothing of Apple's Screen Time in
 * the app, so that a free Apple account can sign it. On: all of it, for an account that Apple allowed it.
 */
module.exports = function withPauseIphone(config, { screenTime = false } = {}) {
  config = withPodfileProperties(config, (mod) => {
    mod.modResults['pause.screenTime'] = String(screenTime);
    return mod;
  });
  config = withAction(config);
  return screenTime ? withScreenTime(config) : config;
};
Object.assign(module.exports, { PARTS, groupOf, ACTION });
