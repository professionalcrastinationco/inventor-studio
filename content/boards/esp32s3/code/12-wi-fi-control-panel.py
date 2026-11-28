# Project 12: Wi-Fi Control Panel
from machine import Pin
import network, socket, time

led = Pin(13, Pin.OUT)
ap = network.WLAN(network.AP_IF)   # your OWN Wi-Fi
ap.active(True)
ap.config(ssid="Inventor-ESP32", password="makeitglow",
          authmode=network.AUTH_WPA2_PSK)

def page():
    secs = str(time.ticks_ms() // 1000)
    return """<html><head><meta name="viewport"
content="width=device-width"><style>
body{font-family:sans-serif;text-align:center;
background:#0F1B3D;color:white}
a{display:block;padding:28px;margin:24px auto;
width:70%;color:white;border-radius:20px;
font-size:32px}
</style></head><body><h1>My ESP32</h1>
<a href="/on" style="background:green">ON</a>
<a href="/off" style="background:red">OFF</a>
<p>Awake for """ + secs + """ seconds</p>
</body></html>"""
server = socket.socket()
server.bind(("0.0.0.0", 80))   # 80: the web's door
server.listen(2)
print("Visit http://192.168.4.1")

while True:
    visitor, addr = server.accept()   # a phone visits!
    visitor.settimeout(3)
    try:
        request = visitor.recv(1024).decode()
        if "GET /on" in request:
            led.on()
        elif "GET /off" in request:
            led.off()
        visitor.send("HTTP/1.0 200 OK\r\n")
        visitor.send("Content-Type: text/html\r\n\r\n")
        visitor.send(page())
    except OSError:
        pass                           # the phone left early
    visitor.close()
