"""Writes the small Xcode project: the app, its four parts, and nothing to compile. project.py <where.xcodeproj>"""
import sys
from pathlib import Path

NAME = 'com.muhasabah.screentime'
GROUP = f'group.{NAME}'
PARTS = [('MuhasabahPausePage', 'pausepage', False, True), ('MuhasabahPauseButtons', 'pausebuttons', False, True), ('MuhasabahPauseMonitor', 'pausemonitor', False, True), ('MuhasabahPauseReport', 'pausereport', True, False)]

out = Path(sys.argv[1])
objects = []
count = 0


def add(isa, body):
    global count
    count += 1
    key = f'B2{count:022X}'
    objects.append(f'\t\t{key} = {{isa = {isa}; {body}}};')
    return key


def many(keys):
    return '(' + ''.join(f'{k}, ' for k in keys) + ')'


def settings(**all):
    return '{' + ''.join(f'{k} = "{v}"; ' for k, v in all.items()) + '}'


def lists(name, build):
    one = add('XCBuildConfiguration', f'name = Release; buildSettings = {build}; ')
    return add('XCConfigurationList', f'buildConfigurations = ({one}, ); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; ')


def put_in():
    return add('PBXShellScriptBuildPhase', 'alwaysOutOfDate = 1; buildActionMask = 2147483647; files = (); inputPaths = ("$(TARGET_BUILD_DIR)/$(EXECUTABLE_PATH)", "$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)", ); name = "Put it in"; outputPaths = (); runOnlyForDeploymentPostprocessing = 0; shellPath = /bin/sh; shellScript = "/bin/sh \\"$SRCROOT/put-in.sh\\"\\n"; ')


def sources(file):
    return add('PBXSourcesBuildPhase', f'buildActionMask = 2147483647; files = ({add("PBXBuildFile", f"fileRef = {file}; ")}, ); runOnlyForDeploymentPostprocessing = 0; ')


def rights(name, group):
    groups = f'<key>com.apple.security.application-groups</key><array><string>{GROUP}</string></array>' if group else ''
    (out.parent / 'rights').mkdir(parents=True, exist_ok=True)
    (out.parent / 'rights' / f'{name}.entitlements').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>com.apple.developer.family-controls</key><true/>{groups}</dict></plist>\n')
    return f'rights/{name}.entitlements'


common = dict(CODE_SIGN_STYLE='Automatic', CURRENT_PROJECT_VERSION='1', SUPPORTED_PLATFORMS='iphoneos iphonesimulator', SUPPORTS_MACCATALYST='NO', SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD='NO', TARGETED_DEVICE_FAMILY='1,2', GENERATE_INFOPLIST_FILE='NO')
main = add('PBXFileReference', 'lastKnownFileType = sourcecode.c.objc; path = start/main.m; sourceTree = "<group>"; ')
empty = add('PBXFileReference', 'lastKnownFileType = sourcecode.c.objc; path = start/part.m; sourceTree = "<group>"; ')
project = 'B2FFFFFFFFFFFFFFFFFFFFFF'
products, targets, waits, plugins, kits = [], [], [], [], []
for name, end, kit, group in PARTS:
    kind = 'wrapper.extensionkit-extension' if kit else 'wrapper.app-extension'
    product = add('PBXFileReference', f'explicitFileType = "{kind}"; includeInIndex = 0; path = {name}.appex; sourceTree = BUILT_PRODUCTS_DIR; ')
    build = lists(name, settings(**common, APPLICATION_EXTENSION_API_ONLY='YES', CODE_SIGN_ENTITLEMENTS=rights(name, group), INFOPLIST_FILE=f'start/{name}.plist', PRODUCT_BUNDLE_IDENTIFIER=f'{NAME}.{end}', PRODUCT_NAME=name, SKIP_INSTALL='YES'))
    target = add('PBXNativeTarget', f'buildConfigurationList = {build}; buildPhases = ({sources(empty)}, {put_in()}, ); buildRules = (); dependencies = (); name = {name}; productName = {name}; productReference = {product}; productType = "com.apple.product-type.{"extensionkit-extension" if kit else "app-extension"}"; ')
    products.append(product)
    targets.append(target)
    proxy = add('PBXContainerItemProxy', f'containerPortal = {project}; proxyType = 1; remoteGlobalIDString = {target}; remoteInfo = {name}; ')
    waits.append(add('PBXTargetDependency', f'target = {target}; targetProxy = {proxy}; '))
    (kits if kit else plugins).append(add('PBXBuildFile', f'fileRef = {product}; settings = {{ATTRIBUTES = (RemoveHeadersOnCopy, ); }}; '))
app = add('PBXFileReference', 'explicitFileType = wrapper.application; includeInIndex = 0; path = Muhasabah.app; sourceTree = BUILT_PRODUCTS_DIR; ')
embed = add('PBXCopyFilesBuildPhase', f'buildActionMask = 2147483647; dstPath = ""; dstSubfolderSpec = 13; files = {many(plugins)}; name = "Embed App Extensions"; runOnlyForDeploymentPostprocessing = 0; ')
embed_kits = add('PBXCopyFilesBuildPhase', f'buildActionMask = 2147483647; dstPath = "$(EXTENSIONS_FOLDER_PATH)"; dstSubfolderSpec = 16; files = {many(kits)}; name = "Embed ExtensionKit Extensions"; runOnlyForDeploymentPostprocessing = 0; ')
build = lists('Muhasabah', settings(**common, CODE_SIGN_ENTITLEMENTS=rights('Muhasabah', True), INFOPLIST_FILE='start/Info.plist', PRODUCT_BUNDLE_IDENTIFIER=NAME, PRODUCT_NAME='Muhasabah'))
phone = add('PBXNativeTarget', f'buildConfigurationList = {build}; buildPhases = ({sources(main)}, {embed}, {embed_kits}, {put_in()}, ); buildRules = (); dependencies = {many(waits)}; name = Muhasabah; productName = Muhasabah; productReference = {app}; productType = "com.apple.product-type.application"; ')
# No team in any target: the one chosen for the whole project then holds for all five
whole = lists('project', settings(ALWAYS_SEARCH_USER_PATHS='NO', CLANG_ENABLE_OBJC_ARC='YES', COPY_PHASE_STRIP='NO', DEBUG_INFORMATION_FORMAT='dwarf', DEVELOPMENT_TEAM='', ENABLE_DEBUG_DYLIB='NO', ENABLE_USER_SCRIPT_SANDBOXING='NO', IPHONEOS_DEPLOYMENT_TARGET='16.4', SDKROOT='iphoneos', STRIP_INSTALLED_PRODUCT='NO', VALIDATE_PRODUCT='NO'))
made = add('PBXGroup', f'children = {many([app, *products])}; name = Products; sourceTree = "<group>"; ')
group = add('PBXGroup', f'children = ({main}, {empty}, {made}, ); sourceTree = "<group>"; ')
objects.append(f'\t\t{project} = {{isa = PBXProject; attributes = {{BuildIndependentTargetsInParallel = 1; LastUpgradeCheck = 2600; }}; buildConfigurationList = {whole}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base, ); mainGroup = {group}; productRefGroup = {made}; projectDirPath = ""; projectRoot = ""; targets = {many([phone, *targets])}; }};')
out.mkdir(parents=True, exist_ok=True)
(out / 'project.pbxproj').write_text('// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 56;\n\tobjects = {\n' + '\n'.join(objects) + f'\n\t}};\n\trootObject = {project};\n}}\n')
ref = f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{phone}" BuildableName="Muhasabah.app" BlueprintName="Muhasabah" ReferencedContainer="container:Muhasabah.xcodeproj"/>'
schemes = out / 'xcshareddata' / 'xcschemes'
schemes.mkdir(parents=True, exist_ok=True)
(schemes / 'Muhasabah.xcscheme').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2600" version="1.7">
   <BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting="NO" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="NO">{ref}</BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <LaunchAction buildConfiguration="Release" selectedDebuggerIdentifier="" selectedLauncherIdentifier="Xcode.IDEFoundation.Launcher.PosixSpawn" launchStyle="0" useCustomWorkingDirectory="NO" ignoresPersistentStateOnLaunch="NO" debugDocumentVersioning="YES" allowLocationSimulation="NO">
      <BuildableProductRunnable runnableDebuggingMode="0">{ref}</BuildableProductRunnable>
   </LaunchAction>
</Scheme>
''')
