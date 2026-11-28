# Project 1: Hello, Blink!
from machine import Pin
import time

led = Pin(18, Pin.OUT)  # the LED is wired to GPIO 18
print("Hello from my ESP32!")

while True:             # repeat forever
    led.on()            # ON: the pin gives 3.3 volts
    time.sleep(0.5)     # wait half a second
    led.off()           # OFF: the pin gives 0 volts
    time.sleep(0.5)
