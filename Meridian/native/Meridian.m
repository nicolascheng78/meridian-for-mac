#import "Bridge.h"
#include <stdio.h>
#include <unistd.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#include <math.h>
#include <fcntl.h>
#include <sys/stat.h>

static NSString *const vaultAccount = @"Private server list";
static NSString *const apiAccount = @"DeepSeek API";
static NSString *const keyService = @"local.meridian.vpn";
static NSString *resource(NSString *name) {return [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:name];}
static NSDictionary *query(NSString *account){
    return @{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
             (__bridge id)kSecAttrService:keyService,(__bridge id)kSecAttrAccount:account};
}
static NSData *loadSecret(NSString *account, OSStatus *status) {
    NSMutableDictionary *q=[query(account) mutableCopy];
    q[(__bridge id)kSecReturnData]=@YES;
    CFTypeRef data=NULL;
    *status=SecItemCopyMatching((__bridge CFDictionaryRef)q,&data);
    return *status==errSecSuccess ? CFBridgingRelease(data):nil;
}
static BOOL hasSecret(NSString *account) {
    // The launch path needs only a yes/no answer for the optional API key.
    NSMutableDictionary *q=[query(account) mutableCopy];
    q[(__bridge id)kSecReturnAttributes]=@YES;
    CFTypeRef attrs=NULL;
    OSStatus s=SecItemCopyMatching((__bridge CFDictionaryRef)q,&attrs);
    if(attrs){ (void)CFBridgingRelease(attrs); }
    return s==errSecSuccess;
}
static BOOL saveSecret(NSString *account,NSData *data,BOOL replace){
    NSMutableDictionary *q=[query(account) mutableCopy];
    q[(__bridge id)kSecValueData]=data;
    q[(__bridge id)kSecAttrLabel]=[@"Meridian · " stringByAppendingString:account];
    OSStatus s=SecItemAdd((__bridge CFDictionaryRef)q,NULL);
    if(s==errSecDuplicateItem && replace){
        NSDictionary *values=@{(__bridge id)kSecValueData:data};
        s=SecItemUpdate((__bridge CFDictionaryRef)query(account),(__bridge CFDictionaryRef)values);
    }
    return s==errSecSuccess;
}
static NSData *vaultKey(void){
    OSStatus status=0;
    NSData *found=loadSecret(vaultAccount,&status);
    if(status==errSecItemNotFound){
        NSMutableData *key=[NSMutableData dataWithLength:32];
        if(SecRandomCopyBytes(kSecRandomDefault,key.length,key.mutableBytes)!=0)return nil;
        if(saveSecret(vaultAccount,key,NO))return key;
        found=loadSecret(vaultAccount,&status);
    }
    return found.length==32?found:nil;
}
static void onMain(void(^block)(void)){dispatch_async(dispatch_get_main_queue(),block);}
static NSImage *menuIcon(BOOL active){
    NSImage *image=[[NSImage alloc]initWithContentsOfFile:resource(active?@"Connected.png":@"Menu.png")];
    image.size=NSMakeSize(19,19); image.template=YES;return image;
}

@interface Meridian : NSObject <NSApplicationDelegate,WKScriptMessageHandler,WKNavigationDelegate>
@property(strong) NSStatusItem *item;
@property(strong) NSPopover *panel;
@property(strong) WKWebView *view,*guide;
@property(strong) NSWindow *guideWindow;
@property(strong) NSTask *task;
@property(strong) NSFileHandle *input;
@property(strong) NSDictionary *state;
@property(copy) NSString *fatal,*identity,*guideSection;
@property BOOL guideReady;
@property BOOL hasKey,ready,quitting,first;
@property(strong) NSImage *onIcon,*offIcon;
@end

@implementation Meridian
- (void)installMenus {
    NSMenu *main=[[NSMenu alloc]initWithTitle:@"Meridian"];
    NSMenuItem *appItem=[main addItemWithTitle:@"Meridian" action:NULL keyEquivalent:@""];
    NSMenu *app=[[NSMenu alloc]initWithTitle:@"Meridian"];
    appItem.submenu=app;
    [app addItemWithTitle:@"Meridian Help" action:@selector(openHelp:) keyEquivalent:@"?"].target=self;
    [app addItemWithTitle:@"Quit Meridian" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenuItem *editItem=[main addItemWithTitle:@"Edit" action:NULL keyEquivalent:@""];
    NSMenu *edit=[[NSMenu alloc]initWithTitle:@"Edit"];editItem.submenu=edit;
    [edit addItemWithTitle:@"Undo" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"Redo" action:@selector(redo:) keyEquivalent:@"Z"];
    [edit addItem:NSMenuItem.separatorItem];
    [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
    NSApp.mainMenu=main;
}
- (void)applicationDidFinishLaunching:(NSNotification*)note {
    [self installMenus];
    self.onIcon=menuIcon(YES);self.offIcon=menuIcon(NO);
    self.item=[NSStatusBar.systemStatusBar statusItemWithLength:NSVariableStatusItemLength];
    self.item.autosaveName=@"MeridianStatus";
    NSStatusBarButton *button=self.item.button;
    button.image=self.offIcon;button.imagePosition=NSImageLeft;
    button.toolTip=@"Meridian · Disconnected";
    button.target=self;button.action=@selector(toggle:);
    [button sendActionOn:NSEventMaskLeftMouseUp|NSEventMaskRightMouseUp];
    self.panel=[NSPopover new]; self.panel.behavior=NSPopoverBehaviorTransient;
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    [config.userContentController addScriptMessageHandler:self name:@"meridian"];
    self.view=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,386,608) configuration:config];
    self.view.navigationDelegate=self;
    self.view.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    NSViewController *controller=[NSViewController new];controller.view=self.view;
    self.panel.contentViewController=controller;
    self.first=![NSUserDefaults.standardUserDefaults boolForKey:@"hasOpenedMeridian"];
    [self loadPanel];
    [self startCore];
}
- (void)loadPanel {
    self.ready=NO;
    NSURL *base=[NSURL fileURLWithPath:resource(@"ui")];
    [self.view loadFileURL:[NSURL fileURLWithPath:resource(@"ui/index.html")] allowingReadAccessToURL:base];
}
- (BOOL)applicationShouldHandleReopen:(NSApplication*)app hasVisibleWindows:(BOOL)visible{
    if(self.ready)[self showPanel];
    return YES;
}
- (void)showPanel {
    if(self.panel.shown)return;
    NSStatusBarButton *button=self.item.button;
    NSScreen *s=button.window.screen?:NSScreen.mainScreen;
    CGFloat h=s.visibleFrame.size.height-32;
    self.panel.contentSize=NSMakeSize(386,h<608 && h>350?h:608);
    [NSApp activateIgnoringOtherApps:YES];
    [self.panel showRelativeToRect:button.bounds ofView:button preferredEdge:NSRectEdgeMinY];
    [self.view.window makeKeyWindow];
    [self.view.window makeFirstResponder:self.view];
    [self prefs];
}
- (void)toggle:(id)sender{
    if(NSApp.currentEvent.type==NSEventTypeRightMouseUp){
        [self.panel close];
        NSMenu *menu=[[NSMenu alloc]initWithTitle:@"Meridian"];
        [menu addItemWithTitle:@"Open Meridian" action:@selector(openItem:) keyEquivalent:@""].target=self;
        if([self.state[@"active"] length]){
            [menu addItemWithTitle:@"Disconnect" action:@selector(disconnect:) keyEquivalent:@""].target=self;
        }
        [menu addItemWithTitle:@"Help & FAQ" action:@selector(openHelp:) keyEquivalent:@""].target=self;
        [menu addItem:NSMenuItem.separatorItem];
        [menu addItemWithTitle:@"Quit Meridian" action:@selector(terminate:) keyEquivalent:@"q"].target=NSApp;
        [menu popUpMenuPositioningItem:nil atLocation:(NSPoint){0,0} inView:self.item.button];
        return;
    }
    if(self.panel.shown)[self.panel performClose:nil];else [self showPanel];
}
- (void)openItem:(id)sender{[self showPanel];}
- (void)disconnect:(id)sender{[self write:@{@"type":@"disconnect"}];}
- (void)startCore {
    NSData *key=vaultKey();
    if(!key){[self fail:@"Allow access to the login Keychain, then reopen Meridian to use your saved servers."];return;}
    self.hasKey=hasSecret(apiAccount);
    NSString *bin=[NSBundle.mainBundle.executablePath.stringByDeletingLastPathComponent stringByAppendingPathComponent:@"MeridianCore"];
    NSTask *task=[NSTask new];task.executableURL=[NSURL fileURLWithPath:bin];task.arguments=@[@"gui"];
    NSPipe *inbound=[NSPipe pipe],*outbound=[NSPipe pipe];
    task.standardInput=inbound;task.standardOutput=outbound;
    NSError *error=nil;
    if(![task launchAndReturnError:&error]){[self fail:@"Couldn’t open the VPN engine. Move a fresh copy of Meridian to Applications and try again."];return;}
    self.task=task;self.input=inbound.fileHandleForWriting;
    NSString *line=[[key base64EncodedStringWithOptions:0] stringByAppendingString:@"\n"];
    if(![self.input writeData:[line dataUsingEncoding:NSUTF8StringEncoding] error:&error]){[self fail:@"The VPN engine didn’t start. Reopen Meridian."];return;}
    int fd=dup(outbound.fileHandleForReading.fileDescriptor);
    dispatch_async(dispatch_get_global_queue(0,0),^{
        FILE *f=fdopen(fd,"r");
        if(f){
            char *buffer=NULL;size_t n=0;ssize_t count=0;
            while((count=getline(&buffer,&n,f))>0){
                @autoreleasepool{
                    if(count>256*1024)continue;
                    NSData *data=[NSData dataWithBytes:buffer length:(NSUInteger)count];
                    id object=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
                    if([object isKindOfClass:NSDictionary.class])onMain(^{[self event:object];});
                }
            }
            free(buffer);fclose(f);
        }
        onMain(^{if(!self.quitting && !self.fatal)[self fail:@"The VPN engine stopped. Your connection may use the normal network. Please quit and reopen Meridian."];});
    });
}
- (void)write:(NSDictionary*)command{
    if(!self.input || !self.task.running){[self fail:self.fatal?:@"Please quit and reopen Meridian."];return;}
    NSData *data=[NSJSONSerialization dataWithJSONObject:command options:0 error:NULL];
    if(!data)return;
    NSError *err=nil;
    if(![self.input writeData:data error:&err] || ![self.input writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding] error:&err]){
        [self fail:@"The VPN controller stopped. Please quit and reopen Meridian."];
    }
}
- (void)emit:(NSDictionary*)object{
    if(!self.ready || !object)return;
    NSData *data=[NSJSONSerialization dataWithJSONObject:object options:0 error:NULL];
    if(!data)return;
    NSString *json=[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding];
    NSString *js=[NSString stringWithFormat:@"window.meridianReceive(%@);",json];
    [self.view evaluateJavaScript:js completionHandler:nil];
}
- (void)fail:(NSString*)reason{
    self.fatal=reason;self.item.button.title=@"";self.item.button.image=self.offIcon;self.item.button.toolTip=@"Meridian · Check connection";
    [self emit:@{@"kind":@"fatal",@"text":reason}];
}
- (void)event:(NSDictionary*)event{
    if([event[@"kind"] isEqualToString:@"fatal"]){[self fail:event[@"text"]];return;}
    if([event[@"kind"] isEqualToString:@"state"]){
        self.state=event;
        BOOL connected=[event[@"phase"] isEqualToString:@"connected"];
        NSString *code=@"";
        NSArray *locations=event[@"locations"];
        for(NSUInteger i=0;i<locations.count;i++){
            NSDictionary *l=locations[i];
            if([l[@"id"] isEqualToString:event[@"active"]])code=l[@"country"];
        }
        self.item.button.image=connected?self.onIcon:self.offIcon;
        BOOL verify=[event[@"progress"][@"step"] isEqualToString:@"verify"];
        BOOL setup=[event[@"setupId"] length]>0;
        self.item.button.title=connected?[@" " stringByAppendingString:code]:(verify?@" ?":((setup||[event[@"active"] length])?@" ·":@""));
        self.item.button.toolTip=connected?[@"Meridian · Connected to " stringByAppendingString:code]:(verify?@"Meridian · Check the server fingerprint":(setup?@"Meridian · Setting up server":([event[@"active"] length]?@"Meridian · Updating connection":@"Meridian · Disconnected")));
    }
    [self emit:event];
}
- (void)prefs{
    SMAppServiceStatus status=SMAppService.mainAppService.status;
    [self emit:@{@"kind":@"prefs",@"hasKey":@(self.hasKey),@"login":@(status==SMAppServiceStatusEnabled),@"needsApproval":@(status==SMAppServiceStatusRequiresApproval)}];
}
- (void)setLogin:(BOOL)enabled{
    SMAppService *svc=SMAppService.mainAppService;
    if(!enabled){
        [svc unregisterWithCompletionHandler:^(NSError *error){onMain(^{
            if(error)[self emit:@{@"kind":@"error",@"text":@"Check System Settings → General → Login Items."}];[self prefs];
        });}];
    }else{
        if(svc.status==SMAppServiceStatusRequiresApproval)[SMAppService openSystemSettingsLoginItems];
        else{
            NSError *err=nil;
            if(![svc registerAndReturnError:&err]){
                [self emit:@{@"kind":@"error",@"text":@"Move Meridian to Applications, then add it in System Settings → General → Login Items."}];
            }
        }
        [self prefs];
    }
}
- (void)chooseKeyFile {
    [self.panel close];
    NSOpenPanel *p=[NSOpenPanel openPanel];
    p.canChooseDirectories=NO;p.canChooseFiles=YES;p.allowsMultipleSelection=NO;p.showsHiddenFiles=YES;
    p.prompt=@"Use key";p.message=@"Choose your SSH private key file. Only your Mac’s SSH client will read it.";
    if([p runModal]==NSModalResponseOK){
        NSString *chosen=p.URL.path;
        if([chosen hasSuffix:@".pub"] || [chosen hasSuffix:@".ppk"]){
            [self showPanel];
            [self emit:@{@"kind":@"error",@"text":@"Choose the OpenSSH private key or .pem file. A .pub file is public. PuTTY .ppk files need conversion first."}];
            return;
        }
        int fd=open(chosen.UTF8String,O_RDONLY|O_NOFOLLOW|O_NONBLOCK|O_CLOEXEC);
        struct stat st;
        if(fd<0 || fstat(fd,&st)!=0 || !S_ISREG(st.st_mode) || st.st_uid!=getuid()){
            if(fd>=0)close(fd);
            [self showPanel];
            [self emit:@{@"kind":@"error",@"text":@"Choose a local SSH key file that belongs to your Mac user."}];
            return;
        }
        if((st.st_mode&0077)!=0){
            NSAlert *alert=[NSAlert new];
            alert.messageText=@"Make this key private?";
            alert.informativeText=@"SSH may refuse this file because others can access it. If you chose your private key, Meridian can limit file permissions to your Mac user. This changes only the selected file.";
            [alert addButtonWithTitle:@"Make Private"];[alert addButtonWithTitle:@"Cancel"];
            if([alert runModal]!=NSAlertFirstButtonReturn){close(fd);[self showPanel];return;}
            if(fchmod(fd,0600)!=0){
                close(fd);[self showPanel];
                [self emit:@{@"kind":@"error",@"text":@"Couldn’t change key permissions. Move the key to a private folder and try again."}];return;
            }
        }
        close(fd);
        self.identity=chosen;
        [self emit:@{@"kind":@"identity",@"chosen":@YES}];
    }
    [self showPanel];
}
- (void)editKey{
    [self.panel close];
    NSAlert *alert=[NSAlert new];
    alert.messageText=@"DeepSeek API key";
    alert.informativeText=@"Use your own API key from platform.deepseek.com. Meridian saves it in your login Keychain. Sending a question or safety report can use API credit.";
    NSSecureTextField *field=[[NSSecureTextField alloc]initWithFrame:NSMakeRect(0,0,310,26)];
    field.placeholderString=@"Paste API key";alert.accessoryView=field;
    [alert addButtonWithTitle:@"Save in Keychain"];[alert addButtonWithTitle:@"Cancel"];
    alert.window.initialFirstResponder=field;
    if([alert runModal]==NSAlertFirstButtonReturn){
        const char *s=field.stringValue.UTF8String;
        BOOL valid=s && strlen(s)>=12 && strlen(s)<=256 && strspn(s,"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_.-")==strlen(s);
        if(!valid)[self emit:@{@"kind":@"chatError",@"text":@"That key looks incomplete. Copy just the API key, without spaces."}];
        else if(saveSecret(apiAccount,[field.stringValue dataUsingEncoding:NSUTF8StringEncoding],YES)){
            self.hasKey=YES;[self write:@{@"type":@"clearChat"}];
        }else [self emit:@{@"kind":@"chatError",@"text":@"Couldn’t save to Keychain. Unlock the login Keychain and try again."}];
    }
    field.stringValue=@"";
    [self showPanel];[self prefs];
}
- (void)removeKey{
    OSStatus status=SecItemDelete((__bridge CFDictionaryRef)query(apiAccount));
    if(status==errSecSuccess||status==errSecItemNotFound){
        self.hasKey=NO;[self write:@{@"type":@"clearChat"}];[self prefs];
    }else [self emit:@{@"kind":@"error",@"text":@"Couldn’t remove the key. Check Keychain Access."}];
}
- (void)showGuideSection{
    if(!self.guideReady || !self.guideSection)return;
    NSString *js=[NSString stringWithFormat:@"window.showTopic('%@')",self.guideSection];
    [self.guide evaluateJavaScript:js completionHandler:nil];
}
- (void)webView:(WKWebView*)web didFinishNavigation:(WKNavigation*)navigation{
    if(web==self.guide){self.guideReady=YES;[self showGuideSection];}
}
- (void)openHelp:(id)sender{
    NSArray *choices=@[@"start",@"buy",@"usage",@"setup",@"fingerprint",@"connect",@"support",@"safety",@"privacy",@"remove",@"faq",@"words",@"maccheck"];
    self.guideSection=([sender isKindOfClass:NSString.class] && [choices containsObject:sender])?sender:@"start";
    [self.panel close];
    if(!self.guideWindow){
        NSRect r=NSScreen.mainScreen.visibleFrame;
        NSRect frame=NSMakeRect(0,0,fmin(980,r.size.width-36),fmin(760,r.size.height-60));
        self.guideWindow=[[NSWindow alloc]initWithContentRect:frame styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];
        self.guideWindow.title=@"Meridian  ·  Help & FAQ";self.guideWindow.releasedWhenClosed=NO;
        self.guideWindow.contentMinSize=NSMakeSize(540,410);
        WKWebViewConfiguration *config=[WKWebViewConfiguration new];
        config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
        self.guide=[[WKWebView alloc]initWithFrame:frame configuration:config];
        self.guide.navigationDelegate=self;
        self.guideWindow.contentView=self.guide;
        [self.guideWindow center];
        NSURL *url=[NSURL fileURLWithPath:resource(@"Help.html")];
        [self.guide loadFileURL:url allowingReadAccessToURL:url];
    }
    [NSApp activateIgnoringOtherApps:YES];[self.guideWindow makeKeyAndOrderFront:nil];[self showGuideSection];
}
- (void)userContentController:(WKUserContentController*)u didReceiveScriptMessage:(WKScriptMessage*)message{
    if(message.webView!=self.view||!message.frameInfo.mainFrame||![message.body isKindOfClass:NSDictionary.class])return;
    NSDictionary *m=message.body;
    NSString *type=m[@"type"];
    if(![type isKindOfClass:NSString.class])return;
    if([type isEqualToString:@"hello"]){
        self.ready=YES;[self prefs];[self emit:self.state];
        if(self.fatal)[self fail:self.fatal];
        if(self.first){
            self.first=NO;
            [NSUserDefaults.standardUserDefaults setBool:YES forKey:@"hasOpenedMeridian"];
            onMain(^{[self showPanel];});
        }
        return;
    }
    if([type isEqualToString:@"help"]){onMain(^{[self openHelp:m[@"section"]];});return;}
    if([type isEqualToString:@"quit"]){onMain(^{[NSApp terminate:nil];});return;}
    if([type isEqualToString:@"setLogin"]){[self setLogin:[m[@"value"] boolValue]];return;}
    if([type isEqualToString:@"chooseIdentity"]){onMain(^{[self chooseKeyFile];});return;}
    if([type isEqualToString:@"clearIdentity"]){self.identity=nil;[self emit:@{@"kind":@"identity",@"chosen":@NO}];return;}
    if([type isEqualToString:@"editKey"]){onMain(^{[self editKey];});return;}
    if([type isEqualToString:@"deleteKey"]){[self removeKey];return;}
    if([type isEqualToString:@"getKey"]){[NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:@"https://platform.deepseek.com/api_keys"]];return;}
    if([type isEqualToString:@"ask"]||[type isEqualToString:@"reviewSafety"]){
        BOOL safety=[type isEqualToString:@"reviewSafety"];
        if(safety && (![m[@"id"] isKindOfClass:NSString.class] || ![m[@"token"] isKindOfClass:NSString.class]))return;
        if(!safety && ![m[@"question"] isKindOfClass:NSString.class])return;
        OSStatus status=0;NSData *raw=loadSecret(apiAccount,&status);
        if(!raw){
            NSString *reason=@"Add a DeepSeek API key and allow Keychain access first.";
            if(safety)[self emit:@{@"kind":@"reviewError",@"id":m[@"id"],@"token":m[@"token"],@"text":reason}];
            else [self emit:@{@"kind":@"chatError",@"text":reason}];
            return;
        }
        NSString *key=[[NSString alloc]initWithData:raw encoding:NSUTF8StringEncoding];
        if(safety){[self write:@{@"type":@"reviewSafety",@"key":key?:@"",@"id":m[@"id"],@"token":m[@"token"]}];return;}
        [self write:@{@"type":@"ask",@"key":key?:@"",@"question":m[@"question"]}];return;
    }
    NSArray *allowed=@[@"connect",@"disconnect",@"dismiss",@"check",@"add",@"retry",@"confirmHost",@"cancelSetup",@"checkMac",@"rename",@"forget",@"stopChat",@"clearChat",@"safety",@"inspectServer",@"cancelInspection",@"stopReview",@"closeSafety"];
    if(![allowed containsObject:type])return;
    NSMutableDictionary *action=[m mutableCopy];[action removeObjectForKey:@"key"];
    if([type isEqualToString:@"add"]||[type isEqualToString:@"retry"]||[type isEqualToString:@"inspectServer"]){
        if(![m[@"ssh"] isKindOfClass:NSDictionary.class])return;
        NSMutableDictionary *ssh=[m[@"ssh"] mutableCopy];[ssh removeObjectForKey:@"identity"];
        if(self.identity)ssh[@"identity"]=self.identity;
        action[@"ssh"]=ssh;
    }
    [self write:action];
}
- (void)webView:(WKWebView*)web decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void(^)(WKNavigationActionPolicy))decide{
    NSURL *u=action.request.URL;
    NSString *path=web==self.view?resource(@"ui/index.html"):resource(@"Help.html");
    if(u.isFileURL && [u.path isEqualToString:path]){decide(WKNavigationActionPolicyAllow);return;}
    if(web==self.guide && action.navigationType==WKNavigationTypeLinkActivated && [u.scheme isEqualToString:@"https"]){
        NSArray *hosts=@[@"support.apple.com",@"docs.digitalocean.com",@"docs.aws.amazon.com",@"aws.amazon.com",@"www.digitalocean.com",@"api-docs.deepseek.com",@"platform.deepseek.com",@"www.anthropic.com",@"www.youtube.com",@"ubuntu.com",@"www.debian.org",@"openvpn.net",@"www.openssl.org",@"www.cloudflare.com"];
        if([hosts containsObject:u.host])[NSWorkspace.sharedWorkspace openURL:u];
    }
    decide(WKNavigationActionPolicyCancel);
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)web{
    if(web==self.view){[self loadPanel];}else{self.guideReady=NO;[web reload];}
}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication*)app{
    if([self.state[@"active"] length]||[self.state[@"setupId"] length]){
        [self.panel close];
        NSAlert *alert=[NSAlert new];alert.messageText=@"Quit Meridian?";
        alert.informativeText=[self.state[@"setupId"] length]?@"Server setup will be interrupted. Retry the saved entry to finish later.":@"The tunnel will disconnect. Internet traffic will use your normal connection.";
        [alert addButtonWithTitle:@"Keep Open"];[alert addButtonWithTitle:@"Quit"];
        if([alert runModal]==NSAlertFirstButtonReturn)return NSTerminateCancel;
    }
    self.quitting=YES;[self.input closeFile];
    return NSTerminateNow;
}
@end

int main(void) {
    @autoreleasepool{
        signal(SIGPIPE,SIG_IGN);
        NSApplication *app=[NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
        __attribute__((objc_precise_lifetime)) Meridian *delegate=[Meridian new];
        app.delegate=delegate;[app run];
    }
    return 0;
}
