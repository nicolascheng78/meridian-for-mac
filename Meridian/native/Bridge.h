#pragma once

// Use Apple's headers on a Mac. For the portable build, the small set of
// public Objective-C declarations below describes the same 64-bit ABI.
// No implementation of an Apple framework is bundled with the app.
#if __has_include(<Cocoa/Cocoa.h>)
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <Security/Security.h>
#import <ServiceManagement/ServiceManagement.h>
#else
#import <objc/NSObject.h>
#include <dispatch/dispatch.h>
#include <stdint.h>
typedef double CGFloat;
typedef struct CGPoint {CGFloat x,y;} NSPoint;
typedef struct CGSize {CGFloat width,height;} NSSize;
typedef struct CGRect {NSPoint origin;NSSize size;} NSRect;
static inline NSRect NSMakeRect(CGFloat x,CGFloat y,CGFloat w,CGFloat h){return (NSRect){{x,y},{w,h}};}
static inline NSSize NSMakeSize(CGFloat w,CGFloat h){return (NSSize){w,h};}
typedef NSInteger NSModalResponse;
typedef NSInteger WKNavigationActionPolicy;
typedef NSInteger NSApplicationTerminateReply;
typedef NSInteger SMAppServiceStatus;
enum {
    NSUTF8StringEncoding = 4, NSApplicationActivationPolicyAccessory = 1,
    NSRectEdgeMinY = 1, NSPopoverBehaviorTransient = 1,
    NSWindowStyleMaskTitled=1,NSWindowStyleMaskClosable=2,NSWindowStyleMaskMiniaturizable=4,NSWindowStyleMaskResizable=8,
    NSBackingStoreBuffered=2, NSImageLeft=2, NSEventTypeRightMouseUp=4,
    NSEventMaskLeftMouseUp=4, NSEventMaskRightMouseUp=16,
    NSAlertFirstButtonReturn=1000,NSModalResponseOK=1,
    WKNavigationActionPolicyCancel=0,WKNavigationActionPolicyAllow=1,WKNavigationTypeLinkActivated=0,
    SMAppServiceStatusEnabled=1, SMAppServiceStatusRequiresApproval=2,
    NSTerminateNow=1,NSTerminateCancel=0,
};
#define NSVariableStatusItemLength (-1.0)
#define NSApp [NSApplication sharedApplication]
@class NSArray,NSDictionary,NSMutableDictionary,NSData,NSMutableData,NSNumber,NSURL,NSError,NSFileHandle,NSPipe,NSURLRequest,NSWindow,NSMenu,NSImage,NSButton,NSView,NSAppearance,NSEvent,NSMenuItem,NSViewController,NSScreen,NSStatusBarButton,WKWebView,WKWebViewConfiguration,WKUserContentController,WKWebsiteDataStore,WKNavigation,WKFrameInfo;
@interface NSString : NSObject
+ (instancetype)stringWithFormat:(NSString*)s,...;
- (instancetype)initWithData:(NSData*)data encoding:(NSUInteger)encoding;
- (NSData*)dataUsingEncoding:(NSUInteger)e;
- (NSString*)stringByAppendingString:(NSString*)s;
- (NSString*)stringByAppendingPathComponent:(NSString*)s;
- (BOOL)isEqualToString:(NSString*)s;
- (BOOL)hasPrefix:(NSString*)s;
- (BOOL)hasSuffix:(NSString*)s;
- (NSString*)stringByDeletingLastPathComponent;
@property(readonly) NSUInteger length;
@property(readonly) const char *UTF8String;
@end
@interface NSNumber : NSObject
+ (NSNumber*)numberWithBool:(BOOL)b;
+ (NSNumber*)numberWithInt:(int)i;
+ (NSNumber*)numberWithInteger:(NSInteger)i;
- (BOOL)boolValue;
@end
@interface NSArray : NSObject
+ (instancetype)arrayWithObjects:(const id[])objs count:(NSUInteger)n;
- (id)objectAtIndexedSubscript:(NSUInteger)idx;
@property(readonly) NSUInteger count;
@property(readonly) id firstObject;
- (BOOL)containsObject:(id)o;
@end
@interface NSDictionary : NSObject
+ (instancetype)dictionaryWithObjects:(const id[])objects forKeys:(const id[])keys count:(NSUInteger)n;
- (id)objectForKeyedSubscript:(id)key;
@end
@interface NSMutableDictionary : NSDictionary
- (void)setObject:(id)value forKeyedSubscript:(id)key;
- (void)removeObjectForKey:(id)key;
@end
@interface NSData : NSObject
+ (instancetype)dataWithBytes:(const void*)bytes length:(NSUInteger)len;
@property(readonly) NSUInteger length;
@property(readonly) const void *bytes;
- (NSString*)base64EncodedStringWithOptions:(NSUInteger)opt;
@end
@interface NSMutableData:NSData
+ (instancetype)dataWithLength:(NSUInteger)n;
@property(readonly) void *mutableBytes;
@end
@interface NSJSONSerialization:NSObject
+ (NSData*)dataWithJSONObject:(id)v options:(NSUInteger)o error:(NSError**)error;
+ (id)JSONObjectWithData:(NSData*)data options:(NSUInteger)o error:(NSError**)error;
@end
@interface NSURL:NSObject
+ (NSURL*)fileURLWithPath:(NSString*)path;
+ (NSURL*)URLWithString:(NSString*)s;
@property(readonly) NSString *path;
@property(readonly) NSString *scheme;
@property(readonly) NSString *host;
@property(readonly) NSString *absoluteString;
@property(readonly) BOOL isFileURL;
@end
@interface NSURLRequest:NSObject
@property(readonly) NSURL *URL;
@end
@interface NSBundle:NSObject
+ (NSBundle*)mainBundle;
@property(readonly) NSString *resourcePath;
@property(readonly) NSString *executablePath;
@property(readonly) NSURL *bundleURL;
@end
@interface NSNotification:NSObject @end
@interface NSError:NSObject @end
@interface NSFileHandle:NSObject
@property(readonly) int fileDescriptor;
- (BOOL)writeData:(NSData*)data error:(NSError**)error;
- (void)closeFile;
@end
@interface NSPipe:NSObject
+ (instancetype)pipe;
@property(readonly) NSFileHandle *fileHandleForReading;
@property(readonly) NSFileHandle *fileHandleForWriting;
@end
@interface NSTask:NSObject
@property(copy) NSURL *executableURL;
@property(copy) NSArray *arguments;
@property(strong) id standardOutput;
@property(strong) id standardInput;
@property(readonly,getter=isRunning) BOOL running;
- (BOOL)launchAndReturnError:(NSError**)err;
- (void)terminate;
@end
@interface NSUserDefaults:NSObject
+ (instancetype)standardUserDefaults;
- (BOOL)boolForKey:(NSString*)key;
- (void)setBool:(BOOL)b forKey:(NSString*)key;
@end
@interface NSWorkspace:NSObject
+ (instancetype)sharedWorkspace;
- (BOOL)openURL:(NSURL*)url;
@end
@interface NSResponder:NSObject @end
@interface NSView:NSResponder
- (instancetype)initWithFrame:(NSRect)frame;
@property(readonly) NSRect bounds;
@property(readonly) NSWindow *window;
@property(copy) NSString *toolTip;
@property(strong) NSAppearance *appearance;
@end
@interface NSViewController:NSResponder
@property(strong) NSView *view;
@end
@interface NSImage:NSObject
- (instancetype)initWithContentsOfFile:(NSString*)file;
@property NSSize size;
@property(getter=isTemplate) BOOL template;
@end
@interface NSButton:NSView
@property(weak) id target;
@property SEL action;
@property(copy) NSString *title;
@property(strong) NSImage *image;
@property NSUInteger imagePosition;
- (NSInteger)sendActionOn:(NSUInteger)mask;
@end
@interface NSStatusBarButton:NSButton @end
@interface NSStatusItem:NSObject
@property(readonly) NSStatusBarButton *button;
@property(copy) NSString *autosaveName;
@property(strong) NSMenu *menu;
@end
@interface NSStatusBar:NSObject
+ (instancetype)systemStatusBar;
- (NSStatusItem*)statusItemWithLength:(CGFloat)length;
@end
@interface NSPopover:NSObject
@property(strong) NSViewController *contentViewController;
@property NSSize contentSize;
@property NSInteger behavior;
@property BOOL animates;
@property(readonly,getter=isShown) BOOL shown;
- (void)showRelativeToRect:(NSRect)rect ofView:(NSView*)view preferredEdge:(NSUInteger)edge;
- (void)performClose:(id)sender;
- (void)close;
@end
@interface NSScreen:NSObject
+ (instancetype)mainScreen;
@property(readonly) NSRect visibleFrame;
@end
@interface NSWindow:NSResponder
- (instancetype)initWithContentRect:(NSRect)r styleMask:(NSUInteger)m backing:(NSUInteger)b defer:(BOOL)d;
@property(copy) NSString *title;
@property(strong) NSView *contentView;
@property NSSize contentMinSize;
@property(weak) NSResponder *initialFirstResponder;
@property(getter=isReleasedWhenClosed) BOOL releasedWhenClosed;
@property(readonly) NSScreen *screen;
- (void)makeKeyAndOrderFront:(id)sender;
- (void)makeKeyWindow;
- (void)center;
- (BOOL)makeFirstResponder:(NSResponder*)r;
@end
@interface NSAlert:NSObject
@property(copy) NSString *messageText;
@property(copy) NSString *informativeText;
@property(strong) NSView *accessoryView;
@property(readonly) NSWindow *window;
- (NSButton*)addButtonWithTitle:(NSString*)t;
- (NSModalResponse)runModal;
@end
@interface NSSecureTextField:NSView
@property(copy) NSString *stringValue;
@property(copy) NSString *placeholderString;
@end
@interface NSOpenPanel:NSWindow
+ (instancetype)openPanel;
@property BOOL canChooseDirectories;
@property BOOL canChooseFiles;
@property BOOL allowsMultipleSelection;
@property BOOL showsHiddenFiles;
@property(copy) NSString *prompt;
@property(copy) NSString *message;
@property(readonly) NSURL *URL;
- (NSModalResponse)runModal;
@end
@interface NSAppearance:NSObject
+ (instancetype)appearanceNamed:(NSString*)name;
@end
extern NSString *const NSAppearanceNameDarkAqua;
@interface NSMenuItem:NSObject
+ (instancetype)separatorItem;
@property(weak) id target;
@property(strong) NSMenu *submenu;
@end
@interface NSMenu:NSObject
- (instancetype)initWithTitle:(NSString*)s;
- (NSMenuItem*)addItemWithTitle:(NSString*)t action:(SEL)a keyEquivalent:(NSString*)k;
- (void)addItem:(NSMenuItem*)item;
- (BOOL)popUpMenuPositioningItem:(NSMenuItem*)i atLocation:(NSPoint)p inView:(NSView*)v;
@end
@interface NSEvent:NSObject
@property(readonly) NSUInteger type;
@end
@protocol NSApplicationDelegate <NSObject> @end
@interface NSApplication:NSResponder
+ (instancetype)sharedApplication;
@property(weak) id delegate;
@property(strong) NSMenu *mainMenu;
@property(readonly) NSEvent *currentEvent;
- (BOOL)setActivationPolicy:(NSInteger)policy;
- (void)activateIgnoringOtherApps:(BOOL)b;
- (void)run;
- (void)terminate:(id)sender;
@end
@protocol WKScriptMessageHandler <NSObject> @end
@protocol WKNavigationDelegate <NSObject> @end
@interface WKScriptMessage:NSObject
@property(readonly) id body;
@property(readonly) WKWebView *webView;
@property(readonly) WKFrameInfo *frameInfo;
@end
@interface WKFrameInfo:NSObject
@property(readonly,getter=isMainFrame) BOOL mainFrame;
@end
@interface WKUserContentController:NSObject
- (void)addScriptMessageHandler:(id)handler name:(NSString*)name;
@end
@interface WKWebsiteDataStore:NSObject
+ (instancetype)nonPersistentDataStore;
@end
@interface WKWebViewConfiguration:NSObject
@property(strong) WKWebsiteDataStore *websiteDataStore;
@property(strong) WKUserContentController *userContentController;
@end
@interface WKNavigation:NSObject @end
@interface WKNavigationAction:NSObject
@property(readonly) NSURLRequest *request;
@property(readonly) NSInteger navigationType;
@end
@interface WKWebView:NSView
- (instancetype)initWithFrame:(NSRect)r configuration:(WKWebViewConfiguration*)c;
@property(weak) id navigationDelegate;
- (WKNavigation*)loadFileURL:(NSURL*)url allowingReadAccessToURL:(NSURL*)base;
- (void)evaluateJavaScript:(NSString*)js completionHandler:(void(^)(id,NSError*))callback;
- (WKNavigation*)reload;
@end
@interface SMAppService:NSObject
+ (instancetype)mainAppService;
+ (void)openSystemSettingsLoginItems;
@property(readonly) SMAppServiceStatus status;
- (BOOL)registerAndReturnError:(NSError**)e;
- (void)unregisterWithCompletionHandler:(void(^)(NSError*))handler;
@end
typedef const void * CFTypeRef;
typedef const void * CFDictionaryRef;
typedef int32_t OSStatus;
typedef const void *SecRandomRef;
extern const SecRandomRef kSecRandomDefault;
extern int SecRandomCopyBytes(SecRandomRef,size_t,void*);
extern const CFTypeRef kSecClass,kSecClassGenericPassword,kSecAttrAccount,kSecAttrService,kSecReturnData,kSecReturnAttributes,kSecValueData,kSecAttrLabel;
extern OSStatus SecItemAdd(CFDictionaryRef,CFTypeRef*);
extern OSStatus SecItemUpdate(CFDictionaryRef,CFDictionaryRef);
extern OSStatus SecItemCopyMatching(CFDictionaryRef,CFTypeRef*);
extern OSStatus SecItemDelete(CFDictionaryRef);
#define errSecSuccess 0
#define errSecItemNotFound (-25300)
#define errSecDuplicateItem (-25299)
#define CFBridgingRelease(x) ((__bridge_transfer id)(x))
#endif
