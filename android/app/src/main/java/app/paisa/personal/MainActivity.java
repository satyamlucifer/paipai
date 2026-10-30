package app.paisa.personal;

import android.Manifest;
import android.app.Activity;
import androidx.core.splashscreen.SplashScreen;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.Settings;
import android.util.AtomicFile;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.webkit.WebViewAssetLoader;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Bundled UI and atomic, app-private storage. Never navigates to remote content; the only network access is the
 *  page's own requests to the PaiPai server (BuildConfig.API_ORIGIN) for sign-in and sync. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final Uri API = Uri.parse(BuildConfig.API_ORIGIN);
    private static final int EXPORT_FILE = 41;
    private static final int IMPORT_FILE = 42;
    private static final int RECOVERY_FOLDER = 43;
    private static final int SMS_PERMISSION = 44, NOTIFY_PERMISSION = 45, PICK_FILE = 46;
    private static final int MAX_BYTES = 20 * 1024 * 1024;
    private WebView webView;
    private volatile boolean pageReady;
    private AtomicFile ledger;
    private LedgerStore database;
    private RecoveryCopies recovery;
    private SecureStore secrets;
    private byte[] pendingExport;
    private volatile String launchTarget;
    private android.webkit.ValueCallback<Uri[]> pickedFile;
    private volatile String sharedText;

    @Override public void onCreate(Bundle state) {
        SplashScreen splash=SplashScreen.installSplashScreen(this);
        super.onCreate(state);
        splash.setKeepOnScreenCondition(()->!pageReady);
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->pageReady=true,8000);
        launchTarget=getIntent().getStringExtra("open");
        takeShare(getIntent());
        database=new LedgerStore(this);
        recovery=new RecoveryCopies(this);
        secrets=new SecureStore(this);
        ReminderReceiver.schedule(this); // in case a force stop cleared the alarm
        ledger = new AtomicFile(new File(getFilesDir(), "ledger.json"));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(243,245,242));
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        root.setOnApplyWindowInsetsListener((view,insets) -> {
            if(Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            } else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        root.requestApplyInsets();
        webView.setBackgroundColor(Color.rgb(243,245,242));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        // A page's <input type="file"> (the CAS PDF in Portfolio) opens Android's own picker; the page reads only the file you choose.
        webView.setWebChromeClient(new android.webkit.WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,android.webkit.ValueCallback<Uri[]> callback,FileChooserParams params){
                if(pickedFile!=null)pickedFile.onReceiveValue(null);
                pickedFile=callback;
                try{startActivityForResult(params.createIntent(),PICK_FILE);return true;}
                catch(Exception e){pickedFile=null;return false;}
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageCommitVisible(WebView view,String url){pageReady=true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost()) && uri.getPath()!=null && uri.getPath().startsWith("/assets/")) {
                    WebResourceResponse response=loader.shouldInterceptRequest(uri);
                    if(response!=null)return response;
                }
                // Sign-in and sync calls to the PaiPai server go out normally; everything else stays blocked.
                if("https".equals(uri.getScheme()) && API.getHost()!=null && API.getHost().equals(uri.getHost()) && uri.getPort()==API.getPort())return null;
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().equals(ORIGIN+"/assets/index.html");
            }
        });
        webView.addJavascriptInterface(new StoreBridge(),"PaisaNative");
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);
        webView.loadUrl(ORIGIN+"/assets/index.html");
        webView.postDelayed(this::offerHomeIcon,1500);
    }
    private void offerHomeIcon() {
        if(isFinishing())return;
        ShortcutManager shortcuts=getSystemService(ShortcutManager.class);
        if(shortcuts!=null&&shortcuts.isRequestPinShortcutSupported()) {
            try {
                Intent open=new Intent(this,MainActivity.class).setAction(Intent.ACTION_MAIN);
                ShortcutInfo icon=new ShortcutInfo.Builder(this,"paisa-home").setShortLabel("PaiPai")
                    .setIcon(Icon.createWithResource(this,R.drawable.ic_wallet)).setIntent(open).build();
                shortcuts.updateShortcuts(java.util.Collections.singletonList(icon));
                if(getPreferences(MODE_PRIVATE).getBoolean("home_icon_requested",false))return;
                if(shortcuts.requestPinShortcut(icon,null))getPreferences(MODE_PRIVATE).edit().putBoolean("home_icon_requested",true).apply();
            }catch(IllegalStateException ignored){/* User can open the launcher icon after unlocking. */}
        }
    }
    private void handleBack() {
        webView.evaluateJavascript("Boolean(window.paisaBack && window.paisaBack())", result -> {if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override public void onBackPressed() {handleBack();}
    private byte[] readLimited(InputStream input) throws Exception {
        try(InputStream stream=input;ByteArrayOutputStream result=new ByteArrayOutputStream()) {
            byte[] buffer=new byte[8192];int n;
            while((n=stream.read(buffer))!=-1){if(result.size()+n>MAX_BYTES)throw new Exception("Data file is too large.");result.write(buffer,0,n);}
            return result.toByteArray();
        }
    }
    private String error(String message) {
        try{return new JSONObject().put("error",message).toString();}catch(Exception ignored){return "{\"error\":\"Storage failed\"}";}
    }
    public final class StoreBridge {
        @JavascriptInterface public synchronized String readSnapshot() {
            try {
                String saved=database.read();if(saved!=null)return saved;
                if(ledger.getBaseFile().exists() || new File(getFilesDir(),"ledger.json.bak").exists()){
                    String legacy=new String(readLimited(ledger.openRead()),StandardCharsets.UTF_8);
                    new JSONObject(legacy).getJSONArray("transactions");database.write(legacy);return legacy;
                }
                return new String(readLimited(getAssets().open("empty-snapshot.json")),StandardCharsets.UTF_8);
            }catch(Exception e){return error("Could not read saved data. Existing data has been kept.");}
        }
        @JavascriptInterface public synchronized String writeSnapshot(String text) {
            try {
                if(text.getBytes(StandardCharsets.UTF_8).length>MAX_BYTES)throw new Exception("Data file is too large.");
                JSONObject data=new JSONObject(text);
                int version=data.getInt("version");if(version!=1&&version!=2)throw new Exception("Unsupported data version.");
                data.getJSONArray("transactions");data.getJSONArray("categories");data.getJSONArray("candidates");data.getJSONObject("analysis");
                database.write(text);
            }catch(Exception e){return error("Save failed. Your previous data has been kept.");}
            recovery.write(text);
            return "{\"ok\":true}";
        }
        @JavascriptInterface public String backupStatus(){return recovery.status();}
        @JavascriptInterface public String apiOrigin(){return BuildConfig.API_ORIGIN;}
        @JavascriptInterface public String dataOwner(){String owner=secrets.get("data-owner");return owner==null?"":owner;}
        @JavascriptInterface public synchronized String claimDataOwner(String id){
            try{String owner=secrets.get("data-owner");if(owner!=null)return owner.equals(id)?"{\"ok\":true}":error("Account mismatch");secrets.put("data-owner",id);return "{\"ok\":true}";}
            catch(Exception e){return error("Could not protect account binding");}
        }
        @JavascriptInterface public String readAuth(){String token=secrets.get("session");return token==null?"":token;}
        @JavascriptInterface public void saveAuth(String token){secrets.put("session",token);}
        @JavascriptInterface public void clearAuth(){secrets.remove("session");}
        @JavascriptInterface public void signInWithGoogle(String clientId,String nonce){runOnUiThread(()->googleSignIn(clientId,nonce));}
        @JavascriptInterface public String smsStatus(){
            try{android.app.NotificationManager notifications=getSystemService(android.app.NotificationManager.class);
                return new JSONObject().put("available",BuildConfig.SMS_CAPTURE).put("version",BuildConfig.VERSION_NAME)
                .put("granted",BuildConfig.SMS_CAPTURE&&checkSelfPermission(Manifest.permission.READ_SMS)==PackageManager.PERMISSION_GRANTED)
                .put("asked",getPreferences(MODE_PRIVATE).getBoolean("sms_asked",false)).put("rationale",shouldShowRequestPermissionRationale(Manifest.permission.READ_SMS))
                .put("notifications",notifications!=null&&notifications.areNotificationsEnabled()).toString();}catch(Exception e){return "{}";}
        }
        @JavascriptInterface public void requestSms(){
            if(!BuildConfig.SMS_CAPTURE)return;
            runOnUiThread(()->{
                getPreferences(MODE_PRIVATE).edit().putBoolean("sms_asked",true).apply();
                requestPermissions(Build.VERSION.SDK_INT>=33?new String[]{Manifest.permission.READ_SMS,Manifest.permission.RECEIVE_SMS,Manifest.permission.POST_NOTIFICATIONS}
                    :new String[]{Manifest.permission.READ_SMS,Manifest.permission.RECEIVE_SMS},SMS_PERMISSION);
            });
        }
        /** Reads the inbox off the UI thread and answers through window.paipaiSms. */
        @JavascriptInterface public void scanSms(String since){
            long from;try{from=Long.parseLong(since);}catch(Exception e){from=0;}
            final long start=from;
            new Thread(()->{String result=SmsCapture.scan(MainActivity.this,start);
                runOnUiThread(()->{if(!isDestroyed())webView.evaluateJavascript("window.paipaiSms&&window.paipaiSms("+JSONObject.quote(result)+")",null);});}).start();
        }
        @JavascriptInterface public void openAppSettings(){
            runOnUiThread(()->{try{startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.fromParts("package",getPackageName(),null)));}
                catch(Exception e){Toast.makeText(MainActivity.this,"Open Settings → Apps → PaiPai.",Toast.LENGTH_LONG).show();}});
        }
        @JavascriptInterface public String reminder(){return ReminderReceiver.status(MainActivity.this);}
        /** Turning the reminder on asks for notification permission (Android 13+); the page hears back through window.paipaiReminder. */
        @JavascriptInterface public void setReminder(boolean on,int hour,int minute){
            if(hour<0||hour>23||minute<0||minute>59)return;
            ReminderReceiver.configure(MainActivity.this,on,hour,minute);
            if(on&&Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY_PERMISSION));
        }
        @JavascriptInterface public void setReminderSummary(String json){if(json!=null&&json.length()<8000)ReminderReceiver.saveSummary(MainActivity.this,json);}
        @JavascriptInterface public String launchTarget(){String target=launchTarget;launchTarget=null;return target==null?"":target;}
        @JavascriptInterface public String sharedText(){String text=sharedText;sharedText=null;return text==null?"":text;}
        @JavascriptInterface public void chooseBackupFolder(){
            runOnUiThread(()->{
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
                try{startActivityForResult(intent,RECOVERY_FOLDER);}catch(Exception e){Toast.makeText(MainActivity.this,"No folder picker is available.",Toast.LENGTH_LONG).show();}
            });
        }
        @JavascriptInterface public void exportFile(String name,String mime,String text) {
            if(text.length()>MAX_BYTES)return;
            runOnUiThread(()->{
                if(pendingExport!=null)return;
                pendingExport=text.getBytes(StandardCharsets.UTF_8);
                try(FileOutputStream out=openFileOutput("pending-export",MODE_PRIVATE)){out.write(pendingExport);}catch(Exception e){pendingExport=null;Toast.makeText(MainActivity.this,"Cannot prepare export.",Toast.LENGTH_LONG).show();return;}
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/csv".equals(mime)?"text/csv":"application/json");
                intent.putExtra(Intent.EXTRA_TITLE,name.replaceAll("[^A-Za-z0-9._-]","_"));
                try{startActivityForResult(intent,EXPORT_FILE);}catch(Exception e){pendingExport=null;Toast.makeText(MainActivity.this,"No file picker is available.",Toast.LENGTH_LONG).show();}
            });
        }
        @JavascriptInterface public void importFile() {
            runOnUiThread(()->{
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/csv","text/comma-separated-values","text/plain","application/octet-stream"});
                try{startActivityForResult(intent,IMPORT_FILE);}catch(Exception e){deliverImport(null,"No file picker is available.");}
            });
        }
    }
    /** Hands a picked file to the page, which validates it and asks before replacing anything. */
    private void deliverImport(String text,String error) {
        webView.evaluateJavascript("(()=>{if(!window.paisaImportResult)return false;window.paisaImportResult("+JSONObject.quote(text)+","+JSONObject.quote(error)+");return true})()",result->{
            if(!"true".equals(result)&&text!=null)Toast.makeText(this,"Import interrupted. Open the import screen and choose the file again.",Toast.LENGTH_LONG).show();
        });
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==PICK_FILE){if(pickedFile!=null)pickedFile.onReceiveValue(android.webkit.WebChromeClient.FileChooserParams.parseResult(resultCode,data));pickedFile=null;return;}
        if(requestCode==RECOVERY_FOLDER){
            if(resultCode!=RESULT_OK||data==null||data.getData()==null)return;
            try{
                Uri tree=data.getData();int flags=data.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                getContentResolver().takePersistableUriPermission(tree,flags);
                recovery.connect(tree,new StoreBridge().readSnapshot());
                Toast.makeText(this,"Recovery folder selected. Check backup status in Settings.",Toast.LENGTH_LONG).show();
            }catch(Exception e){Toast.makeText(this,e.getMessage()==null?"Could not connect folder.":e.getMessage(),Toast.LENGTH_LONG).show();}
        }else if(requestCode==EXPORT_FILE) {
            byte[] content=pendingExport;pendingExport=null;
            if(content==null)try{content=readLimited(openFileInput("pending-export"));}catch(Exception ignored){}
            deleteFile("pending-export");
            if(resultCode==RESULT_OK&&content==null)Toast.makeText(this,"Export interrupted. Please export again.",Toast.LENGTH_LONG).show();
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null&&content!=null) {
                try(OutputStream output=getContentResolver().openOutputStream(data.getData())) {
                    if(output==null)throw new Exception("No output stream");output.write(content);
                    Toast.makeText(this,"Export saved",Toast.LENGTH_SHORT).show();
                }catch(Exception e){Toast.makeText(this,"Export could not be saved. Please try again.",Toast.LENGTH_LONG).show();}
            }
        }else if(requestCode==IMPORT_FILE) {
            if(resultCode!=RESULT_OK||data==null||data.getData()==null){deliverImport(null,null);return;}
            try{deliverImport(new String(readLimited(getContentResolver().openInputStream(data.getData())),StandardCharsets.UTF_8),null);}
            catch(Exception e){deliverImport(null,"Could not read that file. Choose a PaiPai or Paisa backup under 20 MB.");}
        }
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode==SMS_PERMISSION)webView.evaluateJavascript("window.paipaiSmsPermission&&window.paipaiSmsPermission()",null);
        if(requestCode==NOTIFY_PERMISSION)webView.evaluateJavascript("window.paipaiReminder&&window.paipaiReminder()",null);
    }
    @Override protected void onResume(){
        super.onResume();SmsCapture.clear(this);
        webView.evaluateJavascript("window.paipaiResume&&window.paipaiResume();window.dispatchEvent(new Event('paipai-resume'))",null);
    }
    /** Android's Google account sheet. Returns an ID token for PaiPai's web client, bound to the page's nonce; the page
     *  trades it for a PaiPai session. Answers window.paipaiSignIn with {idToken} or {error}. */
    private void googleSignIn(String clientId,String nonce){
        GetSignInWithGoogleOption option=new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build();
        GetCredentialRequest request=new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager.create(this).getCredentialAsync(this,request,new CancellationSignal(),this::runOnUiThread,
            new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
                @Override public void onResult(GetCredentialResponse response){
                    Credential credential=response.getCredential();
                    try{
                        if(!(credential instanceof CustomCredential)||!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType()))throw new Exception("unexpected");
                        signInResult(new JSONObject().put("idToken",GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken()).toString());
                    }catch(Exception e){signInResult(error("Google sign-in returned something unexpected. Try again."));}
                }
                @Override public void onError(GetCredentialException e){
                    signInResult(error(e instanceof GetCredentialCancellationException?"cancelled":e instanceof NoCredentialException?"Add a Google account to this phone in Settings, then try again.":"Google sign-in failed. Check the connection and try again."));
                }
            });
    }
    private void signInResult(String json){if(!isDestroyed())webView.evaluateJavascript("window.paipaiSignIn&&window.paipaiSignIn("+JSONObject.quote(json)+")",null);}
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);
        // From the payment notification (review) or the evening reminder (add when nothing is logged today, else just home).
        if(!takeShare(intent)){String open=intent.getStringExtra("open");if(!"review".equals(open)&&!"add".equals(open))return;launchTarget=open;}
        webView.evaluateJavascript("window.paipaiOpen&&window.paipaiOpen()",null);
    }
    /** A bank SMS shared from Messages: the permission-free way in. The page parses it and asks before saving. */
    private boolean takeShare(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction())||intent.getType()==null||!intent.getType().startsWith("text/"))return false;
        CharSequence text=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if(text==null||text.length()==0)return false;
        sharedText=text.toString().substring(0,Math.min(text.length(),2000));launchTarget="share";return true;
    }
    @Override protected void onDestroy(){webView.removeJavascriptInterface("PaisaNative");webView.destroy();database.close();super.onDestroy();}
}
