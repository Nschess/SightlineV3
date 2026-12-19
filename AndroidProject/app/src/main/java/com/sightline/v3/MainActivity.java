package com.sightline.v3;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.widget.CheckBox;
import androidx.core.content.FileProvider;
import java.io.File;
import android.content.ClipData;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import androidx.webkit.WebResourceErrorCompat;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.net.InetAddress;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Simple isolated game WebView. No JS bridge, tracking, server, or external browser intents. */
public final class MainActivity extends Activity {
    private static final String ASSET_DOMAIN = "appassets.androidplatform.net";
    private static final String OFFLINE_URL = "https://" + ASSET_DOMAIN + "/assets/www/index.html";
    private static final String HOST_BUNDLE_SHA256 = "fdff2b4c92060de1a052153d53c3178dc8b33cd802e905a9189e59862b4a17ea";
    private static final Set<String> FILES = new HashSet<>(Arrays.asList(
        "arsenal-blender-surfaces.js",
        "arsenal-maps/aurora-albedo.png",
        "arsenal-maps/aurora-finish.png",
        "arsenal-maps/aurora-normal.png",
        "arsenal-maps/falcon-albedo.png",
        "arsenal-maps/falcon-field-glove.png",
        "arsenal-maps/falcon-field-sleeve.png",
        "arsenal-maps/falcon-finish.png",
        "arsenal-maps/breacher-sorrel.png",
        "arsenal-maps/scatter-hornet.png",
        "arsenal-maps/ember-mariner.png",
        "arsenal-maps/falcon-graphite.png",
        "arsenal-maps/falcon-limestone.png",
        "arsenal-maps/falcon-normal.png",
        "arsenal-maps/falconfp-albedo.png",
        "arsenal-maps/falconfp-finish.png",
        "arsenal-maps/falconfp-normal.png",
        "arsenal-maps/hawk-albedo.png",
        "arsenal-maps/hawk-finish.png",
        "arsenal-maps/hawk-normal.png",
        "arsenal-maps/kestrel-albedo.png",
        "arsenal-maps/kestrel-finish.png",
        "arsenal-maps/kestrel-normal.png",
        "arsenal-maps/longbow-albedo.png",
        "arsenal-maps/longbow-finish.png",
        "arsenal-maps/longbow-normal.png",
        "arsenal-maps/mako-albedo.png",
        "arsenal-maps/mako-finish.png",
        "arsenal-maps/mako-normal.png",
        "arsenal-maps/mistral-albedo.png",
        "arsenal-maps/mistral-finish.png",
        "arsenal-maps/mistral-normal.png",
        "arsenal-maps/needle-albedo.png",
        "arsenal-maps/needle-finish.png",
        "arsenal-maps/needle-normal.png",
        "arsenal-maps/pinion-albedo.png",
        "arsenal-maps/pinion-finish.png",
        "arsenal-maps/pinion-normal.png",
        "arsenal-maps/rampart-albedo.png",
        "arsenal-maps/rampart-finish.png",
        "arsenal-maps/rampart-normal.png",
        "arsenal-maps/ranger-albedo.png",
        "arsenal-maps/ranger-finish.png",
        "arsenal-maps/ranger-normal.png",
        "arsenal-maps/smg-albedo.png",
        "arsenal-maps/smg-finish.png",
        "arsenal-maps/smg-normal.png",
        "arsenal-maps/stinger-albedo.png",
        "arsenal-maps/stinger-finish.png",
        "arsenal-maps/stinger-normal.png",
        "arsenal-maps/switchback-albedo.png",
        "arsenal-maps/switchback-finish.png",
        "arsenal-maps/switchback-normal.png",
        "arsenal-maps/tide-albedo.png",
        "arsenal-maps/tide-finish.png",
        "arsenal-maps/tide-normal.png",
        "arsenal-maps/vantage-albedo.png",
        "arsenal-maps/vantage-finish.png",
        "arsenal-maps/vantage-normal.png",
        "scene-art/culvert-deck.jpg",
        "scene-art/culvert-liner.jpg",
        "scene-art/culvert-soffit.jpg",
        "scene-art/intake-concrete.jpg",
        "scene-art/tileworks-cover.glb",
        "scene-art/tileworks-r128.js",
        "scene-art/tileworks-shelter.png",
        "scene-art/tileworks.glb",
        "scene-art/yard-crate.jpg",
        "scene-art/yard-flags.jpg",
        "scene-art/yard-sky.jpg",
        "scene-art/yard-stone.jpg",
        "scene-art/yard-zinc.jpg",
        "sidewinder-surface.js",
        "training-prop/Balanced.glb",
        "training-prop/binding.json",
        "training-prop/falcon-contact.json",
        "training-prop/first-person-character.js",
        "training-prop/motion.json",
        "training-prop/presentation.js",
        "index.html", "three.min.js", "mp-transport-policy.js", "vr18-v31.js", "navigation.js", "adventure-world-dev16.js", "castle-soldier-state.js", "squad-tactics.js", "bot-tactics.js", "character-animation-foundation.js", "character-poses.js", "zombie-counterplay.js", "thirdperson-hands.js", "character-prototypes.js", "character-realism.js", "character-realism-v12.js", "riptide-stylized-runtime.js", "riptide-stylized.glb", "ashfall-stylized.glb", "rivet-skeletal-runtime.js", "rivet-cobalt.glb", "rivet-ember.glb", "combat-foundation.js",
        "operators/rivet.glb", "operators/tarn.glb", "operators/quill.glb", "operators/vesper.glb", "operators/cinder.glb", "operators/moss.glb", "operators/brick.glb", "operators/dune.glb",
        "operators/portraits.png",
        "threejs-license.txt", "sightline-theme.mp3",
        "deathmatch-rules.js", "gameplay-mode-rules.js", "survivor-evasion.js", "squad-loadout.js", "zombie-balance.js",
        "zombie-hunt.js", "infection-evasion.js", "weapon-skins.js", "legend-overlay.js", "legendary-packs.js", "character-skins.js", "optics-v1.js", "weapon-realism.js",
        "rook117/rook117-model.js",
        "rook117/foundry-bronze.png", "rook117/foundry-charcoal.png",
        "rook117/rook117_coated_gunmetal_albedo.png", "rook117/rook117_coated_gunmetal_normal.png", "rook117/rook117_coated_gunmetal_roughness.png",
        "rook117/rook117_parkerized_steel_albedo.png", "rook117/rook117_parkerized_steel_normal.png", "rook117/rook117_parkerized_steel_roughness.png",
        "rook117/rook117_graphite_polymer_albedo.png", "rook117/rook117_graphite_polymer_normal.png", "rook117/rook117_graphite_polymer_roughness.png",
        "rook117/rook117_recoil_rubber_albedo.png", "rook117/rook117_recoil_rubber_normal.png", "rook117/rook117_recoil_rubber_roughness.png",
        "rook117/rook117_sight_steel_albedo.png", "rook117/rook117_sight_steel_normal.png", "rook117/rook117_sight_steel_roughness.png",
        "rook117/rook117_recess_albedo.png", "rook117/rook117_recess_normal.png", "rook117/rook117_recess_roughness.png"));
    // Extra bundled modules used by the matching V12 multiplayer host payload.
    private static final Set<String> HOSTED_MODULES = new HashSet<>(Arrays.asList(
        "bot-tactics.js", "character-animation-foundation.js", "character-poses.js", "character-prototypes.js", "character-realism.js", "character-realism-v12.js", "riptide-stylized-runtime.js", "riptide-stylized.glb", "ashfall-stylized.glb", "rivet-skeletal-runtime.js", "rivet-cobalt.glb", "rivet-ember.glb", "zombie-counterplay.js", "mp-transport-policy.js", "adventure-world-dev16.js", "castle-soldier-state.js",
        "weapon-skins.js", "legend-overlay.js", "legendary-packs.js", "character-skins.js", "deathmatch-rules.js", "gameplay-mode-rules.js", "optics-v1.js", "weapon-realism.js", "infection-evasion.js", "zombie-hunt.js"));
    private static final Set<String> LAN_PATHS = new HashSet<>(Arrays.asList("/", "/index.html", "/status", "/favicon.ico"));
    private WebView web;
    private String chosenLanHost;
    private int chosenLanPort = 8080;
    private TextView lanStatus;
    private LinearLayout lanRows;
    private boolean lanScanning, lanForeground;
    private final Runnable lanRefresh = this::discoverLanHosts;
    private WebViewAssetLoader assetLoader;
    private FrameLayout root;
    private boolean showingGame;
    private UpdateManager updater;
    private File verifiedUpdate;
    private boolean returnedFromInstallSettings;
    private boolean startingPhoneHost;
    private final Set<String> reportedWebErrors = new HashSet<>();

    private void logWebPageMetrics(WebView view, String phase) {
        if (!BuildConfig.DEBUG || view == null || view != web || isFinishing()) return;
        final String probe = "(function(){function box(s){var e=document.querySelector(s);if(!e)return null;var r=e.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),display:getComputedStyle(e).display,visibility:getComputedStyle(e).visibility,pointerEvents:getComputedStyle(e).pointerEvents}}function hit(s){var e=document.querySelector(s);if(!e)return null;var r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return t?t.tagName.toLowerCase()+(t.id?'#'+t.id:'')+'.'+String(t.className||'').toString().replace(/\\s+/g,'.'):null}var c=document.getElementById('gl'),v=window.visualViewport;return JSON.stringify({inner:[innerWidth,innerHeight],visual:v?[Math.round(v.width),Math.round(v.height),v.scale]:null,dpr:devicePixelRatio,orientation:screen.orientation?screen.orientation.type:null,route:document.body.getAttribute('data-sl-route'),bodyClass:document.body.className,webview:" + view.getWidth() + "+'x'+" + view.getHeight() + ",stage:box('#stage'),canvas:box('#gl'),canvasPixels:c?[c.width,c.height]:null,intro:{box:box('#sl-intro'),hidden:document.getElementById('sl-intro')?document.getElementById('sl-intro').hidden:null,phase:document.getElementById('sl-intro')&&document.getElementById('sl-intro').getAttribute('data-phase')},sound:box('#mn-sound'),soundSvg:box('#mn-sound svg'),deploy:box('#btn-start'),deployHit:hit('#btn-start'),introBegin:box('#si-begin'),introBeginHit:hit('#si-begin'),introSkip:box('#si-skip'),introSkipHit:hit('#si-skip')})})()";
        view.evaluateJavascript(probe, value -> Log.i("SightlineV6", phase + " layout=" + value));
    }

    private void installWebInputProbe(WebView view) {
        if (!BuildConfig.DEBUG || view == null) return;
        final String probe = "(function(){if(window.__slAndroidInputProbe)return 'already-installed';window.__slAndroidInputProbe=true;['pointerdown','click'].forEach(function(type){document.addEventListener(type,function(e){var b=e.target&&e.target.closest&&e.target.closest('#si-begin,#si-skip,#btn-start,#btn-rules-back,#mn-sound,#mn-nav button,#mn-subnav button,[data-act=rules-back]');if(b)console.info('[SL_ANDROID_INPUT] '+type+' '+(b.id||b.getAttribute('data-act')||b.textContent.trim().slice(0,32)));},true);});return 'installed';})()";
        view.evaluateJavascript(probe, value -> Log.i("SightlineV6", "input probe=" + value));
    }

    @Override public void onCreate(Bundle state) {
        setTheme(R.style.Theme_Sightline); // Switch from the OS branded startup theme without delaying startup.
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                             WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        immersive();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(14, 21, 25));
        setContentView(root);
        updater = new UpdateManager(this);
        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        // Start in the bundled Lobby v10 WebView. The native Offline / LAN
        // launcher remains reachable through Android Back and is not removed.
        openGame(null);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
    }

    private void immersive() {
        // Native immersive fullscreen is distinct from CSS viewport sizing and
        // from browser requestFullscreen (which requires a user gesture).
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller=getWindow().getInsetsController();
            if (controller!=null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive(); // Restore landscape immersive flags after Android dialogs.
    }

    private TextView label(String text, int size) {
        TextView view = new TextView(this);
        view.setText(text); view.setTextSize(size); view.setTextColor(0xffe2eedf);
        view.setPadding(12, 9, 12, 9);
        return view;
    }
    private Button button(String text, Runnable action) {
        Button b = new Button(this);
        b.setText(text); b.setAllCaps(false); b.setMinHeight(52);
        b.setOnClickListener(v -> action.run());
        return b;
    }
    private void showHome() {
        closeLanMenu();
        showingGame = false;
        chosenLanHost = null;
        disposeWeb();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root.removeAllViews();
        ScrollView scroll = new ScrollView(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(20, 12, 20, 18);
        ImageView brand = new ImageView(this);
        brand.setImageResource(R.drawable.sightline_launcher_brand);
        brand.setScaleType(ImageView.ScaleType.FIT_CENTER);
        brand.setContentDescription("Sightline V3 tactical FPS");
        layout.addView(brand, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            Math.round(104 * getResources().getDisplayMetrics().density)));
        layout.addView(label("ANDROID INSTALLATION TEST  ·  NOT A PUBLIC RELEASE", 13));
        layout.addView(label("Offline mode uses game files packaged inside this app. It does not require a PC or internet connection.", 14));
        layout.addView(button("Play Offline", () -> openGame(null)));
        layout.addView(button("LAN", BuildConfig.SECURE_LAN_RELEASE ? this::askForHost : this::showLanMenu));
        layout.addView(label("UPDATES  ·  Optional and free", 17));
        if (updater.enabled()) {
            layout.addView(button("Check for Updates", () -> checkForUpdates(true)));
            CheckBox automatic = new CheckBox(this);
            automatic.setText("Check for updates when I open the launcher");
            automatic.setTextColor(0xffd3e6e1);
            automatic.setChecked(getPreferences(Context.MODE_PRIVATE).getBoolean("optional-update-checks", false));
            automatic.setOnCheckedChangeListener((b, enabled) ->
                getPreferences(Context.MODE_PRIVATE).edit().putBoolean("optional-update-checks",enabled).apply());
            layout.addView(automatic);
            if (verifiedUpdate != null && verifiedUpdate.isFile())
                layout.addView(button("Install Previously Verified Update", this::showInstallDialog));
        } else {
            layout.addView(label("Update checks are disabled until an official HTTPS release feed is configured. Offline play always works.", 12));
        }
        layout.addView(label("Use Android Back to return here. No public servers, accounts, or payments. Local LAN traffic is unencrypted; use only trusted Wi-Fi/hotspot.", 12));
        scroll.addView(layout);
        root.addView(scroll, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        immersive();
        if (updater.enabled() && getPreferences(Context.MODE_PRIVATE).getBoolean("optional-update-checks",false))
            checkForUpdates(false);
    }

    private void checkForUpdates(boolean manual) {
        if (!updater.enabled()) { if (manual) toast("No trusted update feed configured"); return; }
        updater.check((info, error) -> {
            if (showingGame || isFinishing() || isDestroyed()) return; // Never interrupt live matches.
            if (error != null) { if (manual) toast(error); return; }
            if (info == null) { if (manual) toast("Sightline is up to date"); return; }
            new AlertDialog.Builder(this)
                .setTitle("Update Available — " + info.versionName)
                .setMessage("Version " + info.versionName + " (" + info.versionCode + ")\n\n"
                    + info.notes + "\n\nOfficial HTTPS APK: " + info.apkUri
                    + "\n\nDownload and verification are optional. Offline play remains available.")
                .setPositiveButton("Download & Verify", (d,w) -> downloadUpdate(info))
                .setNegativeButton("Later",null)
                .show();
        });
    }

    private void downloadUpdate(UpdateManager.UpdateInfo info) {
        toast("Downloading on a background thread. Offline play remains available.");
        updater.downloadAndVerify(info,(file,error) -> {
            if (isFinishing() || isDestroyed()) return;
            if (error != null) { toast(error); return; }
            verifiedUpdate=file;
            if (!showingGame) showInstallDialog();
            else toast("Verified update is ready. Return Home to install it.");
        });
    }
    private void showInstallDialog() {
        if (verifiedUpdate==null || !verifiedUpdate.isFile()) {
            toast("Verified file is unavailable. Download the update again."); return;
        }
        new AlertDialog.Builder(this)
            .setTitle("Verified Sightline Update")
            .setMessage("APK SHA-256, package name, version and installed signing certificate were checked. "
                + "Android will request your explicit approval. This app will not install anything silently.")
            .setPositiveButton("Open Android Installer", (d,w) -> requestInstall())
            .setNegativeButton("Not Now",null).show();
    }
    private void requestInstall() {
        if (getPackageManager().canRequestPackageInstalls()==false) {
            new AlertDialog.Builder(this).setTitle("Android installation permission")
                .setMessage("Android requires your approval before this app may request an APK installation. "
                    + "Enable only if you trust this source. Return and tap 'Install Previously Verified Update' to continue.")
                .setPositiveButton("Open Android Settings", (d,w) -> {
                    returnedFromInstallSettings=true;
                    Intent settings=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:"+getPackageName()));
                    startActivity(settings);
                }).setNegativeButton("Cancel",null).show();
            return;
        }
        try {
            Uri content=FileProvider.getUriForFile(this,getPackageName()+".fileprovider",verifiedUpdate);
            Intent install=new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(content,"application/vnd.android.package-archive");
            install.setClipData(ClipData.newRawUri("Verified Sightline APK",content));
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(install); // Android installer enforces user approval and signature continuity.
        } catch (ActivityNotFoundException | IllegalArgumentException ex) {
            toast("Android installer unavailable: " + ex.getMessage());
        }
    }
    private void namePhoneLobby() {
        EditText name = new EditText(this);
        name.setSingleLine(true);
        name.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(40)});
        name.setText("Sightline lobby");
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Create Lobby")
            .setView(name).setPositiveButton("Create", null).setNegativeButton("Back", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String room = name.getText().toString().trim();
            if (room.isEmpty() || room.length() > 40 || room.matches("(?s).*[\\p{Cc}\\p{Cf}].*")) {
                name.setError("Enter a lobby name between 1 and 40 characters.");
                return;
            }
            dialog.dismiss();
            startPhoneHost(room);
        }));
        dialog.show();
    }

    private void startPhoneHost(String room) {
        if (!BuildConfig.LAN_HOST_ENABLED || startingPhoneHost) return;
        String ip=LanHostService.lanAddress();
        if(ip==null) {toast("Connect to private Wi-Fi or activate a hotspot first");return;}
        final TextView ownerScreen = lanStatus;
        startingPhoneHost = true;
        if (ownerScreen != null) ownerScreen.setText("Creating lobby…");
        try {
            Intent start=new Intent(this,LanHostService.class);
            if(Build.VERSION.SDK_INT>=26) startForegroundService(start); else startService(start);
        } catch(Exception e) {startingPhoneHost=false;toast("Hosting could not start: "+e.getMessage());return;}
        new Thread(()->{
            boolean ready=false;
            for(int i=0;i<51;i++) {
                try {
                    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("http://"+ip+":8080/status").openConnection();
                    c.setInstanceFollowRedirects(false);c.setConnectTimeout(400);c.setReadTimeout(400);
                    try {ready=c.getResponseCode()==200; if(ready) {
                        java.io.ByteArrayOutputStream buffer=new java.io.ByteArrayOutputStream();
                        try(java.io.InputStream input=c.getInputStream()) { byte[] bytes=new byte[512];int n;while((n=input.read(bytes))!=-1) {buffer.write(bytes,0,n);if(buffer.size()>2048)break;} }
                        String body=new String(buffer.toByteArray(),java.nio.charset.StandardCharsets.UTF_8);
                        try {
                            org.json.JSONObject status = new org.json.JSONObject(body);
                            ready = status.optBoolean("ok",false) && status.optBoolean("managedLobby") &&
                                "sightline-v12-host-prototype".equals(status.optString("game")) &&
                                HOST_BUNDLE_SHA256.equals(status.optString("bundle"));
                        } catch(org.json.JSONException error) { ready=false; }
                    }} finally {c.disconnect();}
                    if(ready)break;
                } catch(Exception ignored) { }
                try {Thread.sleep(160);}catch(InterruptedException e){Thread.currentThread().interrupt();break;}
            }
            final boolean available=ready;
            runOnUiThread(()->{
                startingPhoneHost = false;
                if (isFinishing() || isDestroyed() || ownerScreen != lanStatus || !lanForeground) {
                    stopService(new Intent(this,LanHostService.class));
                    return;
                }
                if(available) {
                    openGame(ip,true,8080,room);
                } else {
                    String reason="Host did not become ready";
                    try {
                        File report=new File(getFilesDir(),"phone-host-last-error.txt");
                        if(report.isFile() && report.length()<1024) {
                            byte[] buf=java.nio.file.Files.readAllBytes(report.toPath());
                            reason=new String(buf,java.nio.charset.StandardCharsets.UTF_8);
                        }
                    } catch(Exception ignored) { }
                    toast(reason + ". No room opened.");
                    stopService(new Intent(this,LanHostService.class));
                    discoverLanHosts();
                }
            });
        },"sightline-lan-ready").start();
    }
    private void askForHost() {
        if (BuildConfig.SECURE_LAN_RELEASE) {
            String host = BuildConfig.LAN_TLS_HOST;
            if (host == null || host.isEmpty()) { toast("This release has no approved secure host configuration"); return; }
            new AlertDialog.Builder(this)
                .setTitle("Join approved secure LAN host")
                .setMessage("Connect to " + host + ":8080 over HTTPS/WSS. Android will validate the host certificate normally; no override is available.")
                .setPositiveButton("Connect", (d, w) -> openGame(host))
                .setNegativeButton("Cancel", null).show();
            return;
        }
        showLanMenu();
    }

    private static final int DISCOVERY_PORT = 49192;
    private static final class LanHostCandidate {
        String address, id, mode, map, phase, name, hostName;
        int players, maxPlayers, port;
        boolean compatible;
        boolean full() { return players >= maxPlayers; }
        String label() {
            String status = "lobby".equals(phase) ? "Waiting" : ("post".equals(phase) || "matchend".equals(phase)) ? "Match ended" : "In match";
            return name + " · " + hostName + " · " + displayMode(mode) + " · " + map + " · " + players + "/" + maxPlayers + " · " + status;
        }
    }
    private static boolean privateLanAddress(String value) {
        if (value == null) return false;
        String[] p=value.split("\\."); if(p.length!=4)return false;
        int[] n=new int[4];
        try { for(int i=0;i<4;i++){if(p[i].isEmpty()||p[i].length()>3)return false;n[i]=Integer.parseInt(p[i]);if(n[i]<0||n[i]>255)return false;} }
        catch(NumberFormatException e) { return false; }
        return n[3]>0&&n[3]<255&&(n[0]==10||(n[0]==172&&n[1]>=16&&n[1]<=31)||(n[0]==192&&n[1]==168));
    }
    private static boolean validPrivateBroadcast(InetAddress address) {
        return address instanceof java.net.Inet4Address && privateLanAddress(address.getHostAddress());
    }
    private static InetAddress directedBroadcast(java.net.InterfaceAddress iface) {
        InetAddress configured=iface.getBroadcast();
        if(configured!=null)return configured;
        InetAddress local=iface.getAddress();short prefix=iface.getNetworkPrefixLength();
        if(!(local instanceof java.net.Inet4Address)||prefix<1||prefix>30)return null;
        byte[] bytes=local.getAddress();int ip=((bytes[0]&255)<<24)|((bytes[1]&255)<<16)|((bytes[2]&255)<<8)|(bytes[3]&255);
        int mask=(int)(0xffffffffL<<(32-prefix));int broadcast=(ip&mask)|~mask;
        byte[] out=new byte[]{(byte)(broadcast>>>24),(byte)(broadcast>>>16),(byte)(broadcast>>>8),(byte)broadcast};
        try{return InetAddress.getByAddress(out);}catch(java.net.UnknownHostException ignored){return null;}
    }
    private static String displayMode(String mode) {
        switch(mode) {
            case "versus": return "Tactical";
            case "deathmatch": return "Team Deathmatch";
            case "ffa": return "Free-for-all";
            case "outbreak": return "Co-op Outbreak";
            case "infection": return "Infection";
            case "bomb": return "Bomb Defusal";
            default: return mode;
        }
    }

    private void closeLanMenu() {
        if (lanStatus != null) lanStatus.removeCallbacks(lanRefresh);
        lanStatus = null;
        lanRows = null;
    }

    private void showLanMenu() {
        if (BuildConfig.SECURE_LAN_RELEASE) { askForHost(); return; }
        closeLanMenu();
        chosenLanHost = null;
        showingGame = false;
        disposeWeb();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root.removeAllViews();
        ScrollView scroll = new ScrollView(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(20, 12, 20, 18);
        layout.addView(label("LAN", 22));
        Button create = button("Create Lobby", this::namePhoneLobby);
        create.setEnabled(BuildConfig.LAN_HOST_ENABLED);
        layout.addView(create);
        if (!BuildConfig.LAN_HOST_ENABLED) layout.addView(label("This build joins lobbies. On a PC, open Play Sightline and choose Create Lobby.", 14));
        layout.addView(label("Available Lobbies", 18));
        lanStatus = label("Searching nearby…", 14);
        layout.addView(lanStatus);
        layout.addView(button("Refresh", this::discoverLanHosts));
        lanRows = new LinearLayout(this);
        lanRows.setOrientation(LinearLayout.VERTICAL);
        layout.addView(lanRows);
        layout.addView(button("Advanced connection", this::showManualHostEntry));
        layout.addView(button("Back", this::showHome));
        scroll.addView(layout);
        root.addView(scroll);
        discoverLanHosts();
    }

    private void discoverLanHosts() {
        TextView status = lanStatus;
        if (status == null || !lanForeground || lanScanning) return;
        status.removeCallbacks(lanRefresh);
        status.setText("Searching nearby…");
        lanScanning = true;
        new Thread(() -> {
            java.util.List<LanHostCandidate> hosts;
            try { hosts = scanLanHosts(); }
            catch (Exception e) { hosts = java.util.Collections.emptyList(); }
            final java.util.List<LanHostCandidate> results = hosts;
            runOnUiThread(() -> {
                lanScanning = false;
                if (isFinishing() || isDestroyed() || !lanForeground) return;
                if (lanStatus != status) { discoverLanHosts(); return; }
                showLanHostResults(results);
                status.postDelayed(lanRefresh, 8000);
            });
        }, "sightline-lan-discovery").start();
    }

    private java.util.List<LanHostCandidate> scanLanHosts() throws Exception {
        byte[] nonceBytes=new byte[16]; new java.security.SecureRandom().nextBytes(nonceBytes);
        StringBuilder nonce=new StringBuilder(32); for(byte b:nonceBytes)nonce.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        org.json.JSONObject probe=new org.json.JSONObject(); probe.put("service","sightline-v3-lan");probe.put("kind","probe");probe.put("version",1);probe.put("nonce",nonce.toString());
        byte[] payload=probe.toString().getBytes(StandardCharsets.UTF_8);
        java.util.Set<String> targets=new java.util.LinkedHashSet<>();
        java.util.Enumeration<java.net.NetworkInterface> interfaces=java.net.NetworkInterface.getNetworkInterfaces();
        while(interfaces!=null&&interfaces.hasMoreElements()&&targets.size()<8) {
            java.net.NetworkInterface network=interfaces.nextElement();
            try { if(!network.isUp()||network.isLoopback()||network.isVirtual())continue; } catch(Exception ignored) { continue; }
            for(java.net.InterfaceAddress ia:network.getInterfaceAddresses()) {
                InetAddress local=ia.getAddress(),broadcast=directedBroadcast(ia);
                if(local==null||!(local instanceof java.net.Inet4Address)||!privateLanAddress(local.getHostAddress())||!validPrivateBroadcast(broadcast))continue;
                targets.add(broadcast.getHostAddress()); if(targets.size()>=8)break;
            }
        }
        if(targets.isEmpty())return new java.util.ArrayList<>();
        java.util.Map<String,LanHostCandidate> candidates=new java.util.LinkedHashMap<>();
        try(java.net.DatagramSocket socket=new java.net.DatagramSocket(null)) {
            socket.setReuseAddress(false);socket.setBroadcast(true);socket.bind(new java.net.InetSocketAddress(0));
            java.net.DatagramPacket request=new java.net.DatagramPacket(payload,payload.length);
            for(String target:targets){request.setAddress(InetAddress.getByName(target));request.setPort(DISCOVERY_PORT);socket.send(request);}
            long deadline=android.os.SystemClock.elapsedRealtime()+1250;
            byte[] buffer=new byte[1024];
            while(android.os.SystemClock.elapsedRealtime()<deadline) {
                int left=(int)Math.max(40,Math.min(250,deadline-android.os.SystemClock.elapsedRealtime()));
                try { socket.setSoTimeout(left);java.net.DatagramPacket reply=new java.net.DatagramPacket(buffer,buffer.length);socket.receive(reply);
                    String source=reply.getAddress().getHostAddress();if(!privateLanAddress(source))continue;
                    org.json.JSONObject offer=new org.json.JSONObject(new String(reply.getData(),reply.getOffset(),reply.getLength(),StandardCharsets.UTF_8));
                    if(!"sightline-v3-lan".equals(offer.optString("service"))||!"offer".equals(offer.optString("kind"))||offer.optInt("version")!=1||!nonce.toString().equals(offer.optString("nonce"))||offer.optInt("protocol")!=2||!"dev".equals(offer.optString("transport")))continue;
                    int port=offer.optInt("port");if(port<1||port>65535)continue;
                    String id=offer.optString("id");if(!id.matches("(?i)[a-f0-9-]{16,64}"))continue;
                    LanHostCandidate c=new LanHostCandidate();c.address=source;c.id=id;c.port=port;c.players=offer.optInt("players",0);c.maxPlayers=offer.optInt("maxPlayers",0);c.mode=offer.optString("mode","lobby");c.map=offer.optString("map","map");c.phase=offer.optString("phase","lobby");
                    if(c.players<0||c.maxPlayers<2||c.players>c.maxPlayers||c.maxPlayers>32)continue;
                    LanHostCandidate prior=candidates.get(id);if(prior==null&&candidates.size()<32)candidates.put(id,c);
                } catch(java.net.SocketTimeoutException | org.json.JSONException ignored) { }
            }
        }
        java.util.concurrent.ExecutorService pool=java.util.concurrent.Executors.newFixedThreadPool(8);
        try {
            java.util.concurrent.CountDownLatch done=new java.util.concurrent.CountDownLatch(candidates.size());
            java.util.List<java.util.concurrent.FutureTask<LanHostCandidate>> checks=new java.util.ArrayList<>();
            for(LanHostCandidate candidate:candidates.values()) {
                java.util.concurrent.FutureTask<LanHostCandidate> task=new java.util.concurrent.FutureTask<LanHostCandidate>(()->verifyLanHost(candidate)) { @Override protected void done(){done.countDown();} };
                checks.add(task);pool.execute(task);
            }
            java.util.List<LanHostCandidate> verified=new java.util.ArrayList<>();
            done.await(900,java.util.concurrent.TimeUnit.MILLISECONDS);
            for(java.util.concurrent.Future<LanHostCandidate> check:checks)if(check.isDone()&&!check.isCancelled())try{LanHostCandidate host=check.get();if(host!=null)verified.add(host);}catch(Exception ignored){}
            for(java.util.concurrent.Future<LanHostCandidate> check:checks)if(!check.isDone())check.cancel(true);
            verified.sort((a,b)->a.address.compareTo(b.address));return verified;
        } finally { pool.shutdownNow(); }
    }
    private LanHostCandidate verifyLanHost(LanHostCandidate candidate) {
        java.net.HttpURLConnection connection=null;
        try {
            connection=(java.net.HttpURLConnection)new java.net.URL("http://"+candidate.address+":"+candidate.port+"/status").openConnection();
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(700);connection.setReadTimeout(700);connection.setUseCaches(false);connection.setRequestProperty("Accept","application/json");
            if(connection.getResponseCode()!=200)return null;
            java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
            try(java.io.InputStream in=connection.getInputStream()){byte[] b=new byte[512];int n;while((n=in.read(b))!=-1){out.write(b,0,n);if(out.size()>4096)return null;}}
            org.json.JSONObject status=new org.json.JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            if(!status.optBoolean("ok")||!"sightline-v12-host-prototype".equals(status.optString("game"))||status.optInt("protocol")!=2||!"dev".equals(status.optString("transport")))return null;
            String discoveryId=status.optString("discoveryId");
            if(!discoveryId.isEmpty()&&!discoveryId.equals(candidate.id))return null;
            candidate.compatible=HOST_BUNDLE_SHA256.equals(status.optString("bundle"));
            candidate.hostName=status.optString("hostName","Host");
            if(status.optBoolean("managedLobby")&&candidate.hostName.isEmpty())return null;
            candidate.name=status.optString("lobbyName","Sightline lobby");
            int players=status.optInt("players",-1),max=status.optInt("maxPlayers",-1);if(players<0||max<2||players>max||max>32)return null;
            candidate.players=players;candidate.maxPlayers=max;candidate.mode=status.optString("mode",candidate.mode);candidate.map=status.optString("mapName",status.optString("map",candidate.map));candidate.phase=status.optString("phase",candidate.phase);return candidate;
        } catch(Exception ignored) { return null; }
        finally { if(connection!=null)connection.disconnect(); }
    }
    private void showLanHostResults(java.util.List<LanHostCandidate> hosts) {
        lanRows.removeAllViews();
        lanStatus.setText(hosts.isEmpty()
            ? "No nearby lobbies. Use the same Wi-Fi or hotspot and check private-network access. Guest Wi-Fi can block discovery."
            : "Choose a lobby to join.");
        for (LanHostCandidate host : hosts) {
            lanRows.addView(label(host.label(), 14));
            Button join = button(!host.compatible ? "Different version" : host.full() ? "Full" : "Join", () -> openGame(host.address,true,host.port));
            join.setEnabled(host.compatible && !host.full());
            lanRows.addView(join);
        }
    }

    private void showManualHostEntry() {
        EditText address = new EditText(this);
        address.setSingleLine(true);
        address.setText(getPreferences(Context.MODE_PRIVATE).getString("lan-ip",
            getPreferences(Context.MODE_PRIVATE).getString("pc-ip", "")));
        address.setHint("192.168.1.20");
        address.setInputType(android.text.InputType.TYPE_CLASS_PHONE);
        int inset = (int)(16 * getResources().getDisplayMetrics().density);
        FrameLayout wrap = new FrameLayout(this);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1,-2);
        lp.setMargins(inset, 0, inset, 0); wrap.addView(address, lp);
        new AlertDialog.Builder(this)
            .setTitle("Join trusted LAN game")
            .setMessage("Enter Phone A's or the PC host's private IPv4 address. Both devices must share the same Wi-Fi or hosting phone hotspot. Port 8080.")
            .setView(wrap)
            .setPositiveButton("Connect", (d, w) -> {
                String ip = HostPolicy.normalize(address.getText().toString());
                if (ip == null) { toast("Enter a private LAN IPv4 address, e.g. 192.168.1.20"); return; }
                getPreferences(Context.MODE_PRIVATE).edit().putString("lan-ip", ip).apply();
                openGame(ip,true);
            }).setNegativeButton("Cancel", null).show();
    }

    private boolean allowed(Uri uri, boolean mainFrame) {
        if (uri == null) return false;
        String scheme=uri.getScheme(), host=uri.getHost(), path=uri.getPath();
        if (scheme == null || host == null || path == null || uri.getUserInfo() != null) return false;
        if ("https".equals(scheme) && ASSET_DOMAIN.equalsIgnoreCase(host) && uri.getPort() == -1
                && chosenLanHost == null && path.startsWith("/assets/www/")) {
            return FILES.contains(path.substring("/assets/www/".length()));
        }
        boolean approvedLanOrigin = chosenLanHost != null && uri.getPort() == chosenLanPort &&
            (BuildConfig.SECURE_LAN_RELEASE
                ? "https".equals(scheme) && BuildConfig.LAN_TLS_HOST.equalsIgnoreCase(host)
                : "http".equals(scheme) && chosenLanHost.equals(host));
        String query=uri.getEncodedQuery();
        boolean autoJoinQuery=mainFrame && !BuildConfig.SECURE_LAN_RELEASE && query!=null &&
            (query.equals("join=1&android=1") || (query.startsWith("join=1&android=1&room=") &&
                query.indexOf('&',22)<0 && uri.getQueryParameter("room")!=null &&
                uri.getQueryParameter("room").length()<=40));
        if (approvedLanOrigin && (uri.getQuery() == null || autoJoinQuery) && uri.getFragment() == null) {
            if (mainFrame) return path.equals("/") || path.equals("/index.html");
            return LAN_PATHS.contains(path) || (path.startsWith("/") && (FILES.contains(path.substring(1)) || HOSTED_MODULES.contains(path.substring(1))));
        }
        return false;
    }
    private WebResourceResponse blockedResponse() {
        byte[] bytes = "Blocked external request".getBytes(StandardCharsets.UTF_8);
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
            java.util.Collections.emptyMap(), new ByteArrayInputStream(bytes));
    }
    private void openGame(String lanHost) {
        openGame(lanHost,false);
    }
    private void openGame(String lanHost, boolean autoJoin) {
        openGame(lanHost,autoJoin,8080);
    }
    private void openGame(String lanHost, boolean autoJoin, int port) {
        openGame(lanHost,autoJoin,port,null);
    }
    private void openGame(String lanHost, boolean autoJoin, int port, String room) {
        if (port < 1 || port > 65535 || (BuildConfig.SECURE_LAN_RELEASE && port != 8080)) return;
        if (lanHost != null) {
            if (BuildConfig.SECURE_LAN_RELEASE) {
                if (BuildConfig.LAN_TLS_HOST == null || BuildConfig.LAN_TLS_HOST.isEmpty()) {
                    toast("This release has no approved secure host configuration"); return;
                }
                if (!BuildConfig.LAN_TLS_HOST.equalsIgnoreCase(lanHost)) {
                    toast("This release can connect only to its approved secure host"); return;
                }
                lanHost = BuildConfig.LAN_TLS_HOST;
            } else {
                lanHost = HostPolicy.normalize(lanHost);
                if (lanHost == null) { toast("Enter a valid private LAN IPv4 address"); return; }
            }
        }
        closeLanMenu();
        chosenLanPort = port;
        chosenLanHost = lanHost;
        disposeWeb();
        root.removeAllViews();
        web = new WebView(this);
        web.setBackgroundColor(0xff111a1c);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        reportedWebErrors.clear();
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if (BuildConfig.DEBUG && message != null) {
                    String text = message.message() + " @ " + message.sourceId() + ":" + message.lineNumber();
                    if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR ||
                        message.messageLevel() == ConsoleMessage.MessageLevel.WARNING ||
                        text.startsWith("[SL_ANDROID_INPUT]")) {
                        if (reportedWebErrors.add(text)) Log.e("SightlineV6", "Web console " + message.messageLevel() + ": " + text);
                    }
                }
                return super.onConsoleMessage(message);
            }
        });
        web.setWebViewClient(new WebViewClientCompat() {
            @Override public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (!BuildConfig.DEBUG || v != web) return;
                Log.i("SightlineV6", "page finished url=" + url + " webview=" + v.getWidth() + "x" + v.getHeight());
                installWebInputProbe(v);
                logWebPageMetrics(v, "loaded");
                v.postDelayed(() -> logWebPageMetrics(v, "after-intro"), 1600);
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest request, WebResourceErrorCompat error) {
                if (BuildConfig.DEBUG && request != null && error != null) {
                    String text = "asset error code=" + error.getErrorCode() + " url=" + request.getUrl();
                    if (reportedWebErrors.add(text)) Log.e("SightlineV6", text);
                }
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest request, WebResourceResponse response) {
                super.onReceivedHttpError(v, request, response);
                if (BuildConfig.DEBUG && request != null && response != null && response.getStatusCode() >= 400) {
                    String text = "HTTP " + response.getStatusCode() + " url=" + request.getUrl();
                    if (reportedWebErrors.add(text)) Log.e("SightlineV6", text);
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri target=request.getUrl();
                if (!BuildConfig.SECURE_LAN_RELEASE && request.isForMainFrame() &&
                        "https://appassets.androidplatform.net/assets/www/lan-menu".equals(target.toString())) {
                    runOnUiThread(MainActivity.this::showLanMenu);
                    return true;
                }
                if (!allowed(target, true)) {
                    runOnUiThread(() -> toast("Blocked a navigation outside Sightline"));
                    return true;
                }
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri u=request.getUrl();
                if (!allowed(u, request.isForMainFrame())) return blockedResponse();
                if (chosenLanHost==null) {
                    WebResourceResponse response=assetLoader.shouldInterceptRequest(u);
                    return response == null ? blockedResponse() : response;
                }
                return null; // Only the selected host's allowed HTTPS/WSS-release or development HTTP/WS files.
            }
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail detail) {
                if (BuildConfig.DEBUG) Log.e("SightlineV6", "WebView renderer process gone; crashed=" + detail.didCrash());
                runOnUiThread(() -> { showHome(); toast("WebView restarted after a rendering process failure"); });
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1,-1, Gravity.CENTER));
        showingGame=true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (lanHost == null) web.loadUrl(OFFLINE_URL);
        else web.loadUrl((BuildConfig.SECURE_LAN_RELEASE ? "https://" : "http://") + lanHost + ":" + port + "/" + (autoJoin ? "?join=1&android=1"+(room==null?"":"&room="+Uri.encode(room)) : ""));
        immersive();
    }
    private void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_LONG).show(); }
    private void disposeWeb() {
        if (web != null) {
            WebView old = web; web=null;
            old.stopLoading(); old.loadUrl("about:blank");
            if (old.getParent() instanceof ViewGroup) ((ViewGroup)old.getParent()).removeView(old);
            old.destroy();
        }
    }
    private void handleBack() {
        if (showingGame) {
            if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null);
            new AlertDialog.Builder(this).setTitle("Return to launcher?")
                .setMessage("Return to Offline / Join LAN selection? If a match is running, it will end.")
                .setPositiveButton("Return", (d,w) -> { if (chosenLanHost != null && !BuildConfig.SECURE_LAN_RELEASE) showLanMenu(); else showHome(); })
                .setNegativeButton("Keep playing", null).show();
        } else if (lanStatus != null) showHome();
        else finish();
    }
    @Override public void onBackPressed() { handleBack(); }
    @Override protected void onPause() {
        lanForeground = false;
        if (lanStatus != null) lanStatus.removeCallbacks(lanRefresh);
        if (web!=null) {
            web.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null);
            web.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume(); immersive();
        lanForeground = true;
        if(lanStatus != null) discoverLanHosts();
        if (web!=null) web.onResume();
        if (returnedFromInstallSettings && !showingGame && root != null) {
            returnedFromInstallSettings=false;
            showHome(); // Re-expose an explicit install button, never auto-launch installer.
        }
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration); immersive();
    }
    @Override protected void onDestroy() {
        if (updater!=null) updater.shutdown();
        disposeWeb(); super.onDestroy();
    }
}



