# Project 9: Joystick Robot Arm
from machine import Pin, PWM, ADC
import time

arm = PWM(Pin(13), freq=50)   # 50 pulses a second
joy_x = ADC(Pin(34))
joy_x.atten(ADC.ATTN_11DB)    # full 0 to 3.3 V
joy_btn = Pin(32, Pin.IN, Pin.PULL_UP)

def move(angle):              # 0 to 180 degrees
    pulse = 500 + angle * 2000 // 180  # 500 to 2500 us
    arm.duty_ns(pulse * 1000)

def wave():
    for i in range(3):
        move(60)
        time.sleep_ms(250)
        move(120)
        time.sleep_ms(250)
while True:
    x = joy_x.read()          # 0 to 4095
    angle = x * 180 // 4095   # turn it into degrees
    move(angle)
    print(angle)
    if joy_btn.value() == 0:  # click!
        wave()
    time.sleep_ms(20)
