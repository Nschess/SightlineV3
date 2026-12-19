package com.sightline.v3;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.Process;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.NetworkInterface;
import java.security.MessageDigest;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;

/** Experimental real Node host; runs in a disposable dedicated process (Node cannot safely restart in-process). */
public final class LanHostService extends Service {
    public static final String STOP = "com.sightline.v3.STOP_PHONE_HOST";
    private static final int NOTIF_ID=8842;
    private static final String LAST_ERROR_FILE="phone-host-last-error.txt";
    private volatile boolean started;
    private native int runNode(String[] argv, String home, String temp);
    @Override public IBinder onBind(Intent intent) { return null; }
    public static String lanAddress() {
        try {
            Enumeration<NetworkInterface> nets=NetworkInterface.getNetworkInterfaces();
            while(nets.hasMoreElements()) {
                NetworkInterface it=nets.nextElement();
                String n=it.getName().toLowerCase(java.util.Locale.ROOT);
                // Do not bind to a cellular interface even when its carrier IP happens to be private.
                if (!(n.startsWith("wlan") || n.startsWith("ap") || n.startsWith("swlan") || n.startsWith("softap")) || !it.isUp() || it.isLoopback()) continue;
                Enumeration<java.net.InetAddress> addresses=it.getInetAddresses();
                while(addresses.hasMoreElements()) {
                    java.net.InetAddress a=addresses.nextElement();
                    if (a instanceof Inet4Address && HostPolicy.normalize(a.getHostAddress()) != null) return a.getHostAddress();
                }
            }
        } catch(Exception ignored) { }
        return null;
    }
    private static String hex(byte[] bytes) {
        StringBuilder b=new StringBuilder(); for(byte x:bytes)b.append(String.format(java.util.Locale.ROOT,"%02x",x&255));return b.toString();
    }
    private void writeFailure(String message) {
        // This app-private file is visible to the Activity even though the server has its own process.
        try {
            String safe=message==null ? "Unknown native hosting failure" : message.replaceAll("[\r\n]+"," ");
            if(safe.length()>350) safe=safe.substring(0,350);
            File file=new File(getFilesDir(), LAST_ERROR_FILE);
            try(FileOutputStream output=new FileOutputStream(file,false)) {
                output.write(safe.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                output.getFD().sync();
            }
        } catch(Exception ignored) { android.util.Log.e("SightlineHost","Failed to persist host error"); }
    }
    private File stage() throws Exception {
        File d=new File(getFilesDir(),"authoritative-host-v12"); if(!d.isDirectory()&&!d.mkdirs()) throw new Exception("Unable to create host data directory");
        Map<String,String> hashes=new HashMap<>();
        byte[] manifest;
        try(InputStream stream=getAssets().open("phone-host/SHA256SUMS")) {
            manifest=readAll(stream);
            String content=new String(manifest,java.nio.charset.StandardCharsets.US_ASCII);
            for(String line:content.split("\n")) if(!line.trim().isEmpty()) {
                String[] parts=line.trim().split("  ",2);
                if(parts.length!=2 || !parts[0].matches("[0-9a-f]{64}") || (!parts[1].matches("[a-z0-9][a-z0-9._/-]*") && !parts[1].equals("training-prop/Balanced.glb") && !parts[1].equals("THREEJS-MIT-LICENSE.txt")) || parts[1].contains("//")) throw new Exception("Bad asset manifest");
                for(String segment:parts[1].split("/")) if(segment.isEmpty() || segment.equals(".") || segment.equals("..")) throw new Exception("Bad asset path");
                if(hashes.put(parts[1],parts[0])!=null) throw new Exception("Duplicate asset path");
            }
        }
        if(hashes.size()!=149 || !hashes.containsKey("arsenal-maps/breacher-sorrel.png") || !hashes.containsKey("arsenal-maps/scatter-hornet.png") || !hashes.containsKey("arsenal-maps/ember-mariner.png") || !hashes.containsKey("arsenal-maps/falcon-limestone.png") || !hashes.containsKey("arsenal-maps/falcon-graphite.png") || !hashes.containsKey("rook117/foundry-bronze.png") || !hashes.containsKey("rook117/foundry-charcoal.png") || !hashes.containsKey("training-prop/Balanced.glb") || !hashes.containsKey("scene-art/tileworks.glb") || !hashes.containsKey("scene-art/tileworks-cover.glb") || !hashes.containsKey("lan-discovery.cjs") || !hashes.containsKey("server.js") || !hashes.containsKey("index.html") || !hashes.containsKey("sightline-theme.mp3") || !hashes.containsKey("mp-transport-policy.js") || !hashes.containsKey("gameplay-mode-rules.js") || !hashes.containsKey("character-realism-v12.js") || !hashes.containsKey("zombie-hunt.js") || !hashes.containsKey("weapon-realism.js") || !hashes.containsKey("legendary-packs.js") || !hashes.containsKey("adventure-world-dev16.js") || !hashes.containsKey("castle-soldier-state.js") || !hashes.containsKey("character-animation-foundation.js") || !hashes.containsKey("riptide-stylized-runtime.js") || !hashes.containsKey("riptide-stylized.glb") || !hashes.containsKey("ashfall-stylized.glb") || !hashes.containsKey("rivet-skeletal-runtime.js") || !hashes.containsKey("rivet-cobalt.glb") || !hashes.containsKey("rivet-ember.glb")) throw new Exception("Incomplete host bundle");
        // The Node host fingerprints the manifest itself on startup.
        hashes.put("SHA256SUMS",hex(MessageDigest.getInstance("SHA-256").digest(manifest)));
        for(Map.Entry<String,String> item:hashes.entrySet()) {
            String name=item.getKey();
            byte[] buf;
            try(InputStream in=getAssets().open("phone-host/"+name)) {buf=readAll(in);}
            if(!item.getValue().equals(hex(MessageDigest.getInstance("SHA-256").digest(buf)))) throw new Exception("Host asset corrupted: "+name);
            File dest=new File(d,name);File parent=dest.getParentFile();
            if(!parent.isDirectory() && !parent.mkdirs()) throw new Exception("Host asset folder could not be created: "+name);
            if(!dest.getCanonicalPath().startsWith(d.getCanonicalPath()+File.separator)) throw new Exception("Host asset path escaped staging directory");
            File tmp=new File(parent,dest.getName()+".pending");
            try(FileOutputStream out=new FileOutputStream(tmp)){out.write(buf);out.getFD().sync();}
            if(!tmp.renameTo(dest)) throw new Exception("Asset installation failed: "+name);
        }
        return d;
    }
    private static byte[] readAll(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream b=new java.io.ByteArrayOutputStream();byte[] buf=new byte[16384];int n;
        while((n=in.read(buf))!=-1) {b.write(buf,0,n);if(b.size()>16_000_000)throw new Exception("Host file too large");}
        return b.toByteArray();
    }
    private Notification notification(String status) {
        String channel="sightline-lan-host";
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(channel,"LAN hosting",NotificationManager.IMPORTANCE_LOW));
        Intent stop=new Intent(this,LanHostService.class).setAction(STOP);
        PendingIntent pending=PendingIntent.getService(this,12,stop,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this,channel).setContentTitle("Sightline phone LAN host")
            .setContentText(status).setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true).addAction(new Notification.Action.Builder(null,"Stop hosting",pending).build()).build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId) {
        if(intent!=null && STOP.equals(intent.getAction())) {stopSelf();return START_NOT_STICKY;}
        if(started) return START_NOT_STICKY;
        started=true;
        try {
            if(Build.VERSION.SDK_INT>=29) startForeground(NOTIF_ID,notification("Starting local server"),ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(NOTIF_ID,notification("Starting local server"));
        } catch(RuntimeException e) {
            writeFailure("Foreground LAN service unavailable: " + e.getClass().getSimpleName());
            android.util.Log.e("SightlineHost","Android refused foreground service",e);
            stopSelf(); return START_NOT_STICKY;
        }
        new Thread(()->{
            try {
                if(!BuildConfig.LAN_HOST_ENABLED) throw new Exception("Native runtime not installed");
                String ip=lanAddress();
                if(ip==null)throw new Exception("No trusted Wi-Fi/hotspot address");
                File error=new File(getFilesDir(), LAST_ERROR_FILE);
                if(error.exists()&&!error.delete()) throw new Exception("Cannot clear previous hosting failure");
                File root=stage();
                final String initialIp=ip;
                new Thread(()->{
                    while(started) {
                        try {Thread.sleep(3000);} catch(InterruptedException e) {return;}
                        if(!initialIp.equals(lanAddress())) { stopSelf(); return; }
                    }
                },"sightline-host-network-watch").start();
                System.loadLibrary("node"); System.loadLibrary("sightline_host");
                getSystemService(NotificationManager.class).notify(NOTIF_ID, notification("Hosting on "+ip+":8080 · trusted Wi-Fi only"));
                int exit=runNode(new String[]{"node",new File(root,"server.js").getAbsolutePath(),"--transport","dev","--managed-lan","--discover-lan","--bind",ip,"--port","8080","--max","2","--total","96","--bots","0"},getFilesDir().getAbsolutePath(), getCacheDir().getAbsolutePath());
                android.util.Log.w("SightlineHost","Node exited: "+exit);
                writeFailure("Authoritative server stopped (native exit " + exit + ")");
            } catch(Throwable t) {android.util.Log.e("SightlineHost","Native server unavailable",t); writeFailure("Native host failed: " + t.getClass().getSimpleName() + (t.getMessage()!=null ? ": " + t.getMessage() : ""));}
            finally {stopSelf();}
        },"sightline-node-host").start();
        return START_NOT_STICKY;
    }
    @Override public void onDestroy() {
        started=false;
        super.onDestroy();
        // Only the dedicated :lanhost process is terminated; the game Activity and its save data survive.
        Process.killProcess(Process.myPid());
    }
}

