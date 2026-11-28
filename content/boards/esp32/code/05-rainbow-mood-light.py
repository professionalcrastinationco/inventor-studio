# Project 5: Rainbow Mood Light
from machine import Pin, PWM, ADC
import time

red, green, blue = PWM(Pin(25)), PWM(Pin(26)), PWM(Pin(27))
knob = ADC(Pin(34))
knob.atten(ADC.ATTN_11DB)   # read the full 0 to 3.3 volts

def set_color(r, g, b):     # each one 0 to 255
    red.duty_u16(r * 257)   # 255 x 257 = 65535, the max
    green.duty_u16(g * 257)
    blue.duty_u16(b * 257)

while True:
    spot = knob.read() * 767 // 4095   # 0 to 767
    if spot < 256:
        set_color(255 - spot, spot, 0)    # red -> green
    elif spot < 512:
        spot = spot - 256
        set_color(0, 255 - spot, spot)    # green -> blue
    else:
        spot = spot - 512
        set_color(spot, 0, 255 - spot)    # blue -> red
    time.sleep_ms(20)
