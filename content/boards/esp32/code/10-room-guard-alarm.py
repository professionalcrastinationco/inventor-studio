# Project 10: Room Guard Alarm
from machine import Pin
import time

pir = Pin(27, Pin.IN)
buzzer = Pin(25, Pin.OUT)
led = Pin(13, Pin.OUT)
button = Pin(32, Pin.IN, Pin.PULL_UP)
armed = True
was_moving = False
alarms = 0

print("Warming up... 60 seconds")
time.sleep(60)
print("Guard is ON!")
while True:
    if button.value() == 0:            # on / off
        armed = not armed
        print("ARMED" if armed else "OFF")
        while button.value() == 0:
            time.sleep_ms(10)          # wait for let-go
        time.sleep_ms(50)              # ignore bounces
    moving = pir.value() == 1
    if armed and moving and not was_moving:
        alarms = alarms + 1            # new motion!
        print(f"Motion! Alarm #{alarms}")
        for i in range(5):             # flash + beep
            led.on()
            buzzer.on()
            time.sleep_ms(150)
            led.off()
            buzzer.off()
            time.sleep_ms(150)
    was_moving = moving
