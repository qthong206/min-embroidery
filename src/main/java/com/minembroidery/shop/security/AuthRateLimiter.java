package com.minembroidery.shop.security;
import com.minembroidery.shop.exception.AuthFlowException;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import java.time.Clock;
import java.util.*;
@Component @Profile("auth-mvp")
public class AuthRateLimiter {
    private final Clock clock;
    private final Map<String,Window> windows=new HashMap<>();
    private static final int MAX_KEYS=10000;
    private static final class Window { long until; int count; Window(long until){this.until=until;} }
    public AuthRateLimiter(Clock clock){this.clock=clock;}
    public synchronized void acquire(String key,int limit,long seconds) {
        long now=clock.millis();windows.entrySet().removeIf(e->e.getValue().until<=now);
        Window window=windows.get(key);
        if(window==null) {
            if(windows.size()>=MAX_KEYS) throw limited(60);
            window=new Window(now+seconds*1000);windows.put(key,window);
        }
        if(window.count>=limit) throw limited(Math.max(1,(window.until-now+999)/1000));
        window.count++;
    }
    public void register(String email,String ip){acquire("register-ip:"+ip,20,3600);acquire("register-email:"+email,5,3600);}
    public void resend(String email,String ip){acquire("resend-ip:"+ip,20,3600);acquire("send-email:"+email,1,60);acquire("resend-email-hour:"+email,5,3600);}
    public void verify(String email,String ip){acquire("verify-ip:"+ip,60,60);acquire("verify-email:"+email,20,60);}
    public void forgot(String email,String ip){acquire("forgot-ip:"+ip,20,3600);acquire("forgot-email-cooldown:"+email,1,60);acquire("forgot-email-hour:"+email,5,3600);}
    public void reset(String email,String ip){acquire("reset-ip:"+ip,60,60);acquire("reset-email:"+email,20,60);}
    public synchronized void noteSent(String email){Window w=new Window(clock.millis()+60000);w.count=1;windows.put("send-email:"+email,w);}
    private AuthFlowException limited(long seconds){return new AuthFlowException(429,"RATE_LIMITED","Vui lòng thử lại sau.",Map.of(),seconds);}
}
