"""VFX_Lantern_Pop: a paper lantern pops on the target: warm swell, one flash, a gold burst that burns away,
a ring of air, and paper embers that drift down and cool.

GameSkill's own example for the effekseer-vfx skill (MIT), written with the skill's primitives.
"""
from vfxkit.primitives import *


def recipe():
 gold=(255,214,120,255); amber=(255,150,50,255); ember=(255,90,30,255)
 return effect('Lantern_Pop','Lantern Pop','hit','fire',.6,[
  shadow('Dark backing',(28,16,10,140),3.0,life=16,delay=6),
  glow('Swell',(255,190,110,170),.8,life=7,size_curve=[[0,.4],[100,1.2]]),
  flash('Pop flash',WHITE,3.6,life=4,delay=6,angle=12),
  sprite('Gold burst','T_Impact01',gold,color_end=amber,delay=6,life=11,size=2.2,size_curve=[[0,.5],[25,1],[100,1.1]],rotation=[0,0,[-40,40]],alpha_texture='T_NoiseTile01',cutoff=DISSOLVE,fade_in=0,fade_out=4,emissive=1.4),
  glow('Warm bloom',(255,140,50,190),3.0,life=15,delay=6),
  tilted_ring('Air ring',(255,225,170,160),1.7,life=12,delay=7,thickness=.2,tilt=(0,60,0)),
  radial_sparks('Sparks',16,gold,color_end=ember,distance=(.8,1.9),life=(10,16),length=(.35,.7),width=.06,delay=7),
  motes('Paper embers',26,(255,180,80,255),color_end=(230,60,20,255),life=(22,27),distance=(.5,1.6),size=(.12,.22),delay=8,travel=dict(end=[0,[-.9,-.5],0],easing='EaseOutQuadratic')),
  smoke('Soot',(140,115,100,230),color_end=(100,88,80,150),count=6,size=(.8,1.2),life=(20,26),delay=9),
 ],peak=.08,impact=.8,delivery=MELEE,design='A slow warm swell, one short white flash, a gold burst that burns away through noise, a tilted ring of air, short radial sparks, then paper embers that drift down, cool to red and fade with a little soot.')
