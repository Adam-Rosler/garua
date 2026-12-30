"""remeta.py [ids] - rewrites only the data sheets <id>.json (after a change of paints, masses, seats ..); geometry and skins stay as they are.   ./run.sh remeta.py moto_125 minibus"""
import sys,importlib
ONE={'van_rutero':'v_van_rutero','bus_costanero':'v_bus_costanero','minibus':'v_minibus','moto_400':'v_moto_400','scooter_e':'v_scooter_e','jetski':'v_jetski','rowboat_motor':'v_rowboat_motor','lifeguard_atv':'v_lifeguard_atv','paraglider_tandem':'v_paraglider_tandem'}
MANY={'truck_carguero':'v_trucks','garbage_truck':'v_trucks','ambulance':'v_vans','police_van':'v_vans','delivery_van':'v_vans','moto_125':'v_moto_125','moto_125_delivery':'v_moto_125','news_heli':'v_helis','police_heli':'v_helis','surfboard_short':'v_surfboards','surfboard_fish':'v_surfboards','surfboard_long':'v_surfboards'}
def one(id):
    if id=='bicycle': import v_bicycle as M; return M.meta_bicycle(M.build_bicycle())
    if id=='bicycle_cargo': import v_bicycle as M; return M.meta_cargo(M.build_cargo())
    M=importlib.import_module(ONE.get(id) or MANY[id]); k=M.build() if id in ONE else M.build(id); M.meta(k,id) if MANY.get(id)=='v_vans' else M.meta(k)
if __name__=='__main__': [one(i) for i in (sys.argv[1:] or [*ONE,*MANY,'bicycle','bicycle_cargo'])]
