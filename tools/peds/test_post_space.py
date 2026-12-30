"""Run with tools/.venv/bin/python -B tools/peds/test_post_space.py."""
import math
import unittest

import numpy as np

import post_space as siting


def street(height=0., parked=False, ring=False):
    ped=({'types':['sidewalk']},dict(
        pt=np.array([[-20.,0.,3.6],[20.,0.,3.6]]),e_off=np.array([0,2]),
        e_type=np.array([0]),e_w=np.array([2.4])))
    roads=({'turns':['straight'],'flags':{'roundabout':4}},dict(
        pt=np.array([[-20.,height,0.],[20.,height,0.]]),l_off=np.array([0,2]),
        l_flags=np.array([4 if ring else 0]),l_kind=np.array([0]),l_turn=np.array([0])))
    n=int(parked)
    parking=dict(p_pos=np.array([[0.,0.,3.6]])[:n],p_yaw=np.full(n,math.pi/2),
                 p_len=np.full(n,5.),p_w=np.full(n,2.1))
    return ped,roads,parking


def jobs(z):
    # An indoor shop and a worker on the street with stable indices and hours.
    return dict(sb=[12,0xffffffff],sc=[0,1],sx=[.25,0.],sz=[.3,z],
                sa=[0.,0.],s0=[8,12],s1=[18,22],sname=['Mercado','Artesanías'])


class PostSpace(unittest.TestCase):
    def test_park_artisan_and_display(self):
        data=jobs(.7)
        args=(['shop','artisan'],{},*street(),[],[])
        self.assertEqual(siting.place(data,*args),1)
        self.assertEqual(data['sx'][0],.25)
        self.assertEqual(data['sz'][0],.3)
        self.assertEqual(data['sname'],['Mercado','Artesanías'])
        self.assertEqual(data['s0'],[8,12])
        self.assertGreater(data['sz'][1],2.22)
        self.assertGreater(data['sz'][1]+1.05*math.cos(data['sa'][1]),2.22)
        self.assertEqual(siting.place(data,*args),0)
        again=jobs(.7)
        siting.place(again,*args)
        self.assertEqual(data,again)

    def test_bay_and_turn(self):
        space=siting.Space(*street(parked=True),[],[])
        self.assertEqual(space.clear([[2.4,3.6],[3.2,3.6]]).tolist(),[False,True])
        ring=siting.Space(*street(ring=True),[],[])
        self.assertEqual(ring.clear([[0.,2.35],[0.,3.6]]).tolist(),[False,True])

    def test_overpass(self):
        data=jobs(.3)
        self.assertEqual(siting.place(data,['shop','artisan'],{},*street(height=-6.4),[],[]),0)
        self.assertEqual(data,jobs(.3))

    def test_kiosk_customer_and_seller(self):
        args=street()
        kiosk=('kiosk_newspaper',0.,2.8,0.,1.4,(3.3,2.14,2.6))
        data=jobs(1.38)
        self.assertEqual(siting.place(data,['shop','kiosk_news'],{1:kiosk},*args,[],[kiosk]),1)
        x,z,a=(data[k][1] for k in ('sx','sz','sa'))
        self.assertLess(math.hypot(x,z-2.8),2.1)
        self.assertGreater(z,2.8+.9+.31)
        user=(x+2.1*math.sin(a),z+2.1*math.cos(a))
        self.assertGreater(user[1],2.8+.9+.31)
        self.assertTrue(siting.Space(*args,[],[kiosk]).clear([(x,z),user]).all())


if __name__=='__main__':
    unittest.main()
