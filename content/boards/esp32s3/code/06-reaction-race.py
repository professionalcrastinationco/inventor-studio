# Project 6: Reaction Race (2 players)
from machine import Pin
import time, random

go_led = Pin(13, Pin.OUT)
leds = [None, Pin(14, Pin.OUT), Pin(17, Pin.OUT)]
btn1 = Pin(11, Pin.IN, Pin.PULL_UP)
btn2 = Pin(12, Pin.IN, Pin.PULL_UP)
buzzer = Pin(15, Pin.OUT)

def who_pressed():  # 0 = nobody, or player 1 or 2
    if btn1.value() == 0: return 1
    if btn2.value() == 0: return 2
    return 0

def beep():
    buzzer.on()
    time.sleep_ms(80)
    buzzer.off()

def ms_since(t):    # milliseconds since time t
    return time.ticks_diff(time.ticks_ms(), t)
while True:
    winner = 0
    wait = random.randint(2000, 6000)  # secret wait
    start = time.ticks_ms()
    while ms_since(start) < wait:
        early = who_pressed()          # jumped the gun?
        if early:
            print("Too soon!")
            winner = 3 - early         # the OTHER player
            break
    if winner == 0:                    # nobody cheated: GO!
        go_led.on()
        beep()
        start = time.ticks_ms()
        while winner == 0:
            winner = who_pressed()
        print(ms_since(start), "ms!")
    go_led.off()
    leds[winner].on()                  # winner's light
    print("Player", winner, "wins!")
    time.sleep(3)
    leds[winner].off()
