#!/usr/bin/env python3
"""Emit minimal TAPI imports for the frameworks already on macOS.

This file contains interface names only. A native build uses xcrun and the
system SDK instead. Missing or unexpected imports fail at link time.
"""
from pathlib import Path
import sys

base=Path(sys.argv[1]);base.mkdir(exist_ok=True,parents=True)
def emit(name,version="A",classes="",functions=""):
    objc=name=="objc"
    install="/usr/lib/libobjc.A.dylib" if objc else f"/System/Library/Frameworks/{name}.framework/Versions/{version}/{name}"
    text=f"""--- !tapi-tbd
tbd-version: 4
targets: [ x86_64-macos, arm64-macos ]
install-name: '{install}'
current-version: 1.0.0
compatibility-version: 1.0.0
exports:
  - targets: [ x86_64-macos, arm64-macos ]
"""
    if classes:text+="    objc-classes: [ "+", ".join(classes.split())+" ]\n"
    if functions:text+="    symbols: [ "+", ".join("_"+x for x in functions.split())+" ]\n"
    text+="...\n"
    path=base/("libobjc.tbd" if objc else f"{name}.framework/{name}.tbd")
    path.parent.mkdir(exist_ok=True)
    path.write_text(text)
emit("objc",classes="NSObject",functions="""_objc_empty_cache objc_alloc objc_alloc_init objc_autoreleasePoolPop objc_autoreleasePoolPush
objc_autoreleaseReturnValue objc_getProperty objc_msgSend objc_msgSend_stret objc_release
objc_retain objc_retainAutoreleaseReturnValue objc_retainAutoreleasedReturnValue objc_setProperty_atomic
objc_setProperty_atomic_copy objc_storeStrong objc_unsafeClaimAutoreleasedReturnValue objc_retainBlock
objc_retainAutorelease objc_msgSendSuper2 objc_opt_class objc_opt_isKindOfClass objc_opt_new
objc_autorelease objc_exception_throw objc_begin_catch objc_end_catch objc_setProperty_nonatomic
objc_setProperty_nonatomic_copy __objc_personality_v0""")
emit("Foundation","C",classes="NSArray NSBundle NSData NSDictionary NSJSONSerialization NSMutableData NSMutableDictionary NSNumber NSPipe NSString NSTask NSURL NSUserDefaults NSFileManager")
emit("AppKit","C",classes="NSAlert NSAppearance NSApplication NSImage NSMenu NSMenuItem NSOpenPanel NSPopover NSScreen NSSecureTextField NSStatusBar NSViewController NSWindow NSWorkspace",functions="NSAppearanceNameDarkAqua")
emit("CoreFoundation",functions="__CFConstantStringClassReference")
emit("Security",functions="""SecItemAdd SecItemCopyMatching SecItemDelete SecItemUpdate SecRandomCopyBytes kSecAttrAccount
kSecAttrLabel kSecAttrService kSecClass kSecClassGenericPassword kSecRandomDefault kSecReturnData kSecReturnAttributes kSecValueData""")
emit("WebKit",classes="WKWebView WKWebViewConfiguration WKWebsiteDataStore WKUserContentController")
emit("ServiceManagement",classes="SMAppService")
