// GARÚA native half of src/phys: everything that has to be fast or has to run inside the Jolt step.
// Linked with the JoltPhysics.js bindings (tools/phys/build_jolt.sh); JS talks to it through g_* exports and one shared scratch block g_io().
// Units: metres, kg, seconds. Body handles are BodyID::GetIndexAndSequenceNumber().
#include <Jolt/Jolt.h>
#include <Jolt/Core/Factory.h>
#include <Jolt/Core/TempAllocator.h>
#include <Jolt/Core/JobSystemSingleThreaded.h>
#include <Jolt/Core/StreamIn.h>
#include <Jolt/Core/StreamUtils.h>
#include <Jolt/Core/UnorderedMap.h>
#include <Jolt/Physics/PhysicsSystem.h>
#include <Jolt/Physics/PhysicsStepListener.h>
#include <Jolt/Physics/Body/BodyCreationSettings.h>
#include <Jolt/Physics/Body/BodyManager.h>
#include <Jolt/Physics/Collision/RayCast.h>
#include <Jolt/Physics/Collision/CastResult.h>
#include <Jolt/Physics/Collision/ShapeCast.h>
#include <Jolt/Physics/Collision/CollideShape.h>
#include <Jolt/Physics/Collision/CollisionDispatch.h>
#include <Jolt/Physics/Collision/CollisionCollectorImpl.h>
#include <Jolt/Physics/Collision/NarrowPhaseQuery.h>
#include <Jolt/Physics/Collision/GroupFilterTable.h>
#include <Jolt/Physics/Collision/BroadPhase/BroadPhaseQuery.h>
#include <Jolt/Physics/Collision/Shape/BoxShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/TaperedCapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/CylinderShape.h>
#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>
#include <Jolt/Physics/Collision/Shape/StaticCompoundShape.h>
#include <Jolt/Physics/Collision/Shape/RotatedTranslatedShape.h>
#include <Jolt/Physics/Collision/Shape/OffsetCenterOfMassShape.h>
#include <Jolt/Physics/Collision/Shape/ScaledShape.h>
#include <Jolt/Physics/Collision/Shape/MeshShape.h>
#include <Jolt/Physics/Collision/Shape/EmptyShape.h>
#include <Jolt/Physics/Collision/Shape/PolyhedronSubmergedVolumeCalculator.h>
#include <Jolt/Physics/Constraints/FixedConstraint.h>
#include <Jolt/Physics/Constraints/PointConstraint.h>
#include <Jolt/Physics/Constraints/DistanceConstraint.h>
#include <Jolt/Physics/Constraints/HingeConstraint.h>
#include <Jolt/Physics/Constraints/SliderConstraint.h>
#include <Jolt/Physics/Constraints/SwingTwistConstraint.h>
#include <Jolt/Physics/Character/CharacterVirtual.h>
#include <emscripten.h>
#include <malloc.h>
#include <cstring>

using namespace JPH;
#define API extern "C" EMSCRIPTEN_KEEPALIVE

// ------------------------------------------------------------------ access to private members of Jolt (explicit instantiation, no patched headers)
template <auto M, class Tag> struct Open { friend constexpr auto open(Tag) { return M; } };
struct TagContacts { friend constexpr auto open(TagContacts); }; template struct Open<&PhysicsSystem::mContactManager, TagContacts>;
struct TagCache { friend constexpr auto open(TagCache); }; template struct Open<&ContactConstraintManager::mCache, TagCache>;
struct TagWrite { friend constexpr auto open(TagWrite); }; template struct Open<&ContactConstraintManager::mCacheWriteIdx, TagWrite>;

// ------------------------------------------------------------------ layers (src/core/types.ts LAYER) and filters
enum : uint32 { L_WORLD = 1, L_DYNAMIC = 2, L_CHARACTER = 4, L_VEHICLE = 8, L_DEBRIS = 16, L_RAGDOLL = 32, L_GLASS = 64, L_SENSOR = 128, L_FOLIAGE = 256 };
constexpr uint MAXB = 24576, NSURF = 32, IOWORDS = 1 << 17;
static const uint32 BPMASK[4] = { L_WORLD | L_GLASS | L_FOLIAGE, L_DYNAMIC | L_CHARACTER | L_VEHICLE | L_RAGDOLL, L_DEBRIS, 0xffffffff };
struct LayerF final : ObjectLayerFilter { uint32 m; explicit LayerF(uint32 k) : m(k) { } bool ShouldCollide(ObjectLayer l) const override { return (l & m & 0xffff) != 0; } };
struct BroadF final : BroadPhaseLayerFilter { uint32 m; explicit BroadF(uint32 k) : m(k) { } bool ShouldCollide(BroadPhaseLayer l) const override { return (BPMASK[(BroadPhaseLayer::Type)l & 3] & m) != 0; } };
struct IgnoreF final : BodyFilter { const uint32 *ids = nullptr; uint n = 0; bool ShouldCollide(const BodyID &b) const override { const uint32 v = b.GetIndexAndSequenceNumber(); for (uint i = 0; i < n; ++i) if (ids[i] == v) return false; return true; } };

// ------------------------------------------------------------------ per body data
enum : uint8 { X_SILENT = 1, X_ASK = 2, X_BROKEN = 4, X_AUTOCCD = 8, X_WET = 16, X_NOPUSH = 32, X_LIVE = 64, X_SHELTER = 128 };
struct Ext { uint8 surface, flags; uint16 joints; float fric, rest, brk, air, buoy, mass; float conv[3]; uint32 tHit, tScrape, tBroke, tAir, tRail, tLoad, tDry; float size, level, flood; };
static Ext gX[MAXB];
alignas(16) static float gCur[MAXB * 8], gPrev[MAXB * 8];
static uint32 gStamp[MAXB], gAct[MAXB], gWas[MAXB]; static uint gActN = 0, gWasN = 0, gSleptN = 0;
alignas(16) static float gIO[IOWORDS];
static inline uint32 *U(uint o) { return reinterpret_cast<uint32 *>(gIO + o); }
static float gDens[NSURF], gFric[NSURF], gRest[NSURF];

static PhysicsSystem *gSys = nullptr; static BodyInterface *gBI = nullptr; static TempAllocator *gTemp = nullptr; static JobSystem *gJobs = nullptr; static const NarrowPhaseQuery *gNQ = nullptr;
static uint32 gTick = 1; static float gDt = 1.0f / 60.0f, gMinImp = 1.0f, gAskImp = 600.0f; static bool gAsk = false; static Vec3 gWind = Vec3::sZero(); static uint32 gRng = 0x9E3779B9;
static inline float rnd() { gRng ^= gRng << 13; gRng ^= gRng >> 17; gRng ^= gRng << 5; return (gRng >> 8) * (1.0f / 16777216.0f); }
static inline Ext &X(const Body &b) { return gX[b.GetID().GetIndex()]; }
static inline uint32 layerOf(const Body &b) { return b.GetObjectLayer() & 0xffff; }
static inline Body *bodyOf(uint32 id) { return id ? gSys->GetBodyLockInterfaceNoLock().TryGetBody(BodyID(id)) : nullptr; }
static inline Vec3 V(const float *p) { return Vec3(p[0], p[1], p[2]); }
static inline Quat Q(const float *p) { Quat q(p[0], p[1], p[2], p[3]); const float l = q.LengthSq(); return l > 1e-12f && l < 1e12f ? q / sqrtf(l) : Quat::sIdentity(); }
/// numbers from outside: what is no number (or infinite) becomes d, the rest stays between lo and hi. One accident of another system must not poison the world
static inline float fin(float v, float d, float lo, float hi) { return fabsf(v) < 1e30f ? (v < lo ? lo : v > hi ? hi : v) : d; }
static inline Vec3 finV(const float *p, float lim) { return Vec3(fin(p[0], 0, -lim, lim), fin(p[1], 0, -lim, lim), fin(p[2], 0, -lim, lim)); }
static inline float len(float v) { return fin(fabsf(v), 0.004f, 0.004f, 4000.0f); } ///< size of a shape
static inline Vec3 unit(float x, float y, float z) { const float l = x * x + y * y + z * z; return l > 1e-12f && l < 1e12f ? Vec3(x, y, z) / sqrtf(l) : Vec3::sAxisY(); }
static inline bool good(Vec3Arg a, Vec3Arg b) { return a.LengthSq() + b.LengthSq() < 1e13f; } ///< a query that makes sense (false for NaN)
static inline uint32 ticks(float seconds) { return uint32(fin(seconds, 0, 0, 1e6f) * 60.0f); }
static inline void put(float *o, Vec3Arg v) { o[0] = v.GetX(); o[1] = v.GetY(); o[2] = v.GetZ(); }

/// surface id and user index (triangle / part) of a sub shape
static void resolve(const Body &b, SubShapeID ss, uint32 &surface, uint32 &sub)
{
	const Shape *s = b.GetShape(); surface = X(b).surface; sub = 0;
	for (int guard = 0; guard < 8; ++guard) switch (s->GetSubType())
	{
	case EShapeSubType::Mesh: { const uint32 u = static_cast<const MeshShape *>(s)->GetTriangleUserData(ss); sub = u & 0xffffff; if (u >> 24) surface = u >> 24; return; }
	case EShapeSubType::StaticCompound: case EShapeSubType::MutableCompound:
	{
		const CompoundShape *c = static_cast<const CompoundShape *>(s); SubShapeID rem; const uint32 i = c->GetSubShapeIndexFromID(ss, rem); if (i >= c->GetNumSubShapes()) return;
		const uint32 u = c->GetSubShape(i).mUserData; sub = u & 0xffffff; if (u >> 24) surface = u >> 24; return;
	}
	case EShapeSubType::RotatedTranslated: case EShapeSubType::Scaled: case EShapeSubType::OffsetCenterOfMass: s = static_cast<const DecoratedShape *>(s)->GetInnerShape(); continue;
	default: return;
	}
}

// ------------------------------------------------------------------ ghosts: boxes in which static geometry is ignored
struct Ghost { Vec3 c, h; Quat qi; uint32 until; uint32 only; };
static Ghost gGhost[64]; static uint gGhostN = 0;
static bool inGhost(Vec3Arg p, uint32 a = 0, uint32 b = 0)
{
	for (uint i = 0; i < gGhostN; ++i) { const Ghost &g = gGhost[i]; if (g.only && g.only != a && g.only != b) continue; const Vec3 d = (g.qi * (p - g.c)).Abs(); if (Vec3::sLessOrEqual(d, g.h).TestAllXYZTrue()) return true; }
	return false;
}
static void addGhost(Vec3Arg c, Vec3Arg h, QuatArg q, float seconds, uint32 only)
{
	uint k = gGhostN; if (gGhostN < 64) ++gGhostN; else { k = 0; for (uint i = 1; i < 64; ++i) if (gGhost[i].until < gGhost[k].until) k = i; }
	gGhost[k] = { c, h, q.Conjugated(), gTick + ticks(seconds) + 1, only };
}
API void g_ghost(float x, float y, float z, float hx, float hy, float hz, float qx, float qy, float qz, float qw, float seconds, uint32 only) { const float q[4] = { qx, qy, qz, qw }; if (good(Vec3(x, y, z), Vec3::sZero())) addGhost(Vec3(x, y, z), Vec3(fin(fabsf(hx), 0, 0, 500), fin(fabsf(hy), 0, 0, 500), fin(fabsf(hz), 0, 0, 500)), Q(q), seconds, only); }

// ------------------------------------------------------------------ contacts
enum : uint32 { E_SENSOR = 1, E_BROKE = 2, E_AGAIN = 4, E_CCD = 8, E_TRIGGER = 16, E_SOFT = 32 };
struct Ev { uint32 a, b; SubShapeID sa, sb; Vec3 p, n; float est, vn, vt, lam; uint32 flags, tries; };
constexpr uint MAXEV = 2048, MAXSCR = 128; static Ev gEv[MAXEV]; static uint gEvN = 0, gEvOut = 0;
struct Scr { uint32 a, b; SubShapeID sa, sb; Vec3 p, n, v; float lam; }; static Scr gScr[MAXSCR]; static uint gScrN = 0;
struct Kick { uint32 b; Vec3 j, p; }; static Kick gKick[512]; static uint gKickN = 0;
static void kick(const Body &b, Vec3Arg j, Vec3Arg p) { if (b.IsDynamic() && gKickN < 512) gKick[gKickN++] = { b.GetID().GetIndexAndSequenceNumber(), j, p }; }
/// asks JS how much impulse (N·s) the static thing in event slot i can take
EM_JS(float, js_ask, (int i), { return Module['garuaAsk'] ? Module['garuaAsk'](i) : 1e30; });

static inline float invMassAt(const Body &b, Vec3Arg r, Vec3Arg n)
{
	if (!b.IsDynamic()) return 0; const MotionProperties *mp = b.GetMotionPropertiesUnchecked(); const Vec3 rn = r.Cross(n);
	return mp->GetInverseMassUnchecked() + rn.Dot(mp->MultiplyWorldSpaceInverseInertiaByVector(b.GetRotation(), rn));
}
static float surfaceValue(const Body &b, const SubShapeID &ss, const float *table, float own) { if (own >= 0) return own; uint32 s, u; resolve(b, ss, s, u); return table[s & (NSURF - 1)]; }
static float combineFriction(const Body &a, const SubShapeID &sa, const Body &b, const SubShapeID &sb) { return sqrtf(surfaceValue(a, sa, gFric, X(a).fric) * surfaceValue(b, sb, gFric, X(b).fric)); }
static float combineRestitution(const Body &a, const SubShapeID &sa, const Body &b, const SubShapeID &sb) { const float x = surfaceValue(a, sa, gRest, X(a).rest), y = surfaceValue(b, sb, gRest, X(b).rest); return max(x, y) * min(1.0f, 0.35f + 4.0f * min(x, y)); }

/// lighter things are knocked about by the capsule of a character, heavier ones have to be pushed (kg)
constexpr float PUSHED = 8.0f;
struct Listener final : ContactListener
{
	ValidateResult OnContactValidate(const Body &, const Body &, RVec3Arg, const CollideShapeResult &) override { return ValidateResult::AcceptAllContactsForThisBodyPair; }
	void OnContactAdded(const Body &a, const Body &b, const ContactManifold &m, ContactSettings &s) override { handle(a, b, m, s, false); }
	void OnContactPersisted(const Body &a, const Body &b, const ContactManifold &m, ContactSettings &s) override { handle(a, b, m, s, true); }
	static Ev *push(const Body &a, const Body &b, const ContactManifold &m, Vec3Arg p, float est, float vn, float vt, uint32 flags)
	{
		if (gEvN >= MAXEV) return nullptr; Ev &e = gEv[gEvN++];
		e = { a.GetID().GetIndexAndSequenceNumber(), b.GetID().GetIndexAndSequenceNumber(), m.mSubShapeID1, m.mSubShapeID2, p, m.mWorldSpaceNormal, est, vn, vt, -1.0f, flags, 0 }; return &e;
	}
	static void handle(const Body &a, const Body &b, const ContactManifold &m, ContactSettings &s, bool persisted)
	{
		Ext &xa = X(a), &xb = X(b); const uint32 la = layerOf(a), lb = layerOf(b);
		if (s.mIsSensor)
		{
			// trigger volumes and foliage: one event when something enters
			if (!persisted && ((la | lb) & (L_SENSOR | L_FOLIAGE))) { const Vec3 p = Vec3(m.mBaseOffset) + m.mRelativeContactPointsOn1[0], v = a.GetPointVelocity(RVec3(p)) - b.GetPointVelocity(RVec3(p)); push(a, b, m, p, 0, 0, v.Length(), E_SENSOR | E_TRIGGER); }
			return;
		}
		if ((xa.flags | xb.flags) & X_BROKEN) { if (((xa.flags & X_BROKEN) && gTick - xa.tBroke < 60) || ((xb.flags & X_BROKEN) && gTick - xb.tBroke < 60)) { s.mIsSensor = true; return; } }
		// the place: on the skin of the static one (a car that breaks through a wall carries its own points along, out of the hole it made)
		const bool fixed = a.IsStatic() || b.IsStatic(); const ContactPoints &on = b.IsStatic() ? m.mRelativeContactPointsOn2 : m.mRelativeContactPointsOn1; Vec3 p = Vec3::sZero(); const uint np = on.size(); for (uint i = 0; i < np; ++i) p += on[i]; p = Vec3(m.mBaseOffset) + p / float(max(np, 1u));
		if (gGhostN && fixed && inGhost(p, a.GetID().GetIndexAndSequenceNumber(), b.GetID().GetIndexAndSequenceNumber())) { s.mIsSensor = true; return; }
		const Vec3 n = m.mWorldSpaceNormal, ra = p - Vec3(a.GetCenterOfMassPosition()), rb = p - Vec3(b.GetCenterOfMassPosition());
		const Vec3 v = (a.IsStatic() ? Vec3::sZero() : a.GetPointVelocityCOM(ra)) - (b.IsStatic() ? Vec3::sZero() : b.GetPointVelocityCOM(rb)); const float vn = v.Dot(n);
		if (xa.conv[0] != 0 || xa.conv[1] != 0 || xa.conv[2] != 0 || xb.conv[0] != 0 || xb.conv[1] != 0 || xb.conv[2] != 0) s.mRelativeLinearSurfaceVelocity = V(xb.conv) - V(xa.conv);
		if (gTick - xa.tLoad < 4 || gTick - xb.tLoad < 4) s.mCombinedRestitution = 0; // somebody stands on it: his weight beside the centre turns it, and Jolt would take that speed for an impact and let it hop
		const uint32 both = la | lb;
		if (both & L_CHARACTER)
		{
			const bool ca = la == L_CHARACTER; const Body &o = ca ? b : a; Ext &xc = ca ? xa : xb; const uint32 lo = ca ? lb : la; const float mc = xc.mass, mo = o.IsDynamic() ? 1.0f / max(1e-6f, o.GetMotionPropertiesUnchecked()->GetInverseMassUnchecked()) : 1e6f;
			if (lo == L_VEHICLE || lo == L_CHARACTER)
			{
				// a person is no lamp post: report the hit, take the momentum of the body from the car, let the owner turn the person into a ragdoll
				s.mIsSensor = true; if (vn > 0.4f && gTick - xc.tHit > 20) { xc.tHit = gTick; const float est = vn * mc * mo / (mc + mo); push(a, b, m, p, est, vn, (v - vn * n).Length(), E_SENSOR); if (vn > 1.2f && lo == L_VEHICLE) kick(o, (ca ? -1.0f : 1.0f) * -0.85f * est * n, p); }
				return;
			}
			if (o.IsDynamic() && (lo == L_RAGDOLL || mo >= PUSHED || (ca ? xb : xa).joints))
			{
				// the walker itself pushes these with the strength of a person (shove); running into them is a bump, limp bodies are nudged softly
				const float dir = ca ? 1.0f : -1.0f; s.mIsSensor = true;
				if (lo == L_RAGDOLL) { if (vn > 0.05f) kick(o, dir * min(vn, 2.5f) * min(mo, 8.0f) * 0.35f * n, p); }
				else if (vn > 2.2f && gTick - xc.tHit > 20) { xc.tHit = gTick; const float est = 0.7f * vn * mc * mo / (mc + mo); push(a, b, m, p, est, vn, (v - vn * n).Length(), E_SENSOR); kick(o, dir * est * n, Vec3(p.GetX(), Vec3(o.GetCenterOfMassPosition()).GetY() * 0.6f + p.GetY() * 0.4f, p.GetZ())); }
				return;
			}
			if (o.IsDynamic() && m.mPenetrationDepth > 0.07f) { s.mIsSensor = true; return; } // squeezed against a wall: let it through instead of shooting it away
		}
		const float ia = invMassAt(a, ra, n) * s.mInvMassScale1, ib = invMassAt(b, rb, n) * s.mInvMassScale2, im = ia + ib; const float est = vn > 0 && im > 0 ? vn * (1 + (vn > 0.8f ? s.mCombinedRestitution : 0)) / im : 0;
		// things that give way before the solver treats them as a rock
		if (est > 0 && vn > 0.5f)
		{
			float cap = 1e30f; int who = 0; const uint32 fl = persisted ? E_AGAIN : 0;
			if (xa.brk > 0 && est > xa.brk) { cap = xa.brk; who = 1; } if (xb.brk > 0 && est > xb.brk && xb.brk < cap) { cap = xb.brk; who = 2; }
			if (gAsk && fixed && est > gAskImp && ((a.IsStatic() ? xa.flags : xb.flags) & X_ASK) && gEvN < MAXEV)
			{
				Ev *e = push(a, b, m, p, est, vn, (v - vn * n).Length(), fl); const float c = js_ask(int(e - gEv)); --gEvN; if (c < est && c < cap) { cap = c; who = a.IsStatic() ? 1 : 2; }
			}
			if (who)
			{
				Ev *e = push(a, b, m, p, est, vn, (v - vn * n).Length(), fl | E_BROKE | (who == 1 ? 64u : 128u)); const Body &w = who == 1 ? a : b, &o = who == 1 ? b : a; Ext &xw = who == 1 ? xa : xb;
				if (!w.IsDynamic())
				{
					if (e) { e->flags |= E_SENSOR; e->est = min(est, cap); }
					s.mIsSensor = true; const float j = min(cap, 0.98f * est); kick(o, (who == 1 ? 1.0f : -1.0f) * j * n, p);
					if (xw.brk > 0 && cap == xw.brk) { xw.flags |= X_BROKEN; xw.tBroke = gTick; }
					else { const Vec3 e2 = o.GetWorldSpaceBounds().GetExtent(); const Quat q = Quat::sFromTo(Vec3::sAxisZ(), n); addGhost(p, Vec3(max(e2.GetX(), e2.GetZ()) + 0.2f, e2.GetY() + 0.25f, 1.1f), fabsf(n.GetY()) < 0.7f ? Quat::sRotation(Vec3::sAxisY(), atan2f(n.GetX(), n.GetZ())) : q, 0.7f, o.GetID().GetIndexAndSequenceNumber()); }
				}
				return;
			}
		}
		if ((xa.flags | xb.flags) & X_SILENT) return;
		if (vn > 0.35f && est >= gMinImp)
		{
			if (!persisted) push(a, b, m, p, est, vn, (v - vn * n).Length(), 0);
			else if (vn > 0.6f) { Ext &xm = a.IsDynamic() ? xa : xb; if (gTick - xm.tHit > 8) { xm.tHit = gTick; push(a, b, m, p, est, vn, (v - vn * n).Length(), E_AGAIN); } }
		}
		else if (persisted && gScrN < MAXSCR)
		{
			const Vec3 t = v - vn * n; if (t.LengthSq() > 1.0f) { Ext &xm = a.IsDynamic() ? xa : xb; if (gTick - xm.tScrape > 5) { xm.tScrape = gTick; gScr[gScrN++] = { a.GetID().GetIndexAndSequenceNumber(), b.GetID().GetIndexAndSequenceNumber(), m.mSubShapeID1, m.mSubShapeID2, p, n, t, 0 }; } }
		}
	}
};
static Listener gListener;

/// impulse the solver really applied to a contact in the last finished sub step; < 0 = contact unknown
static float appliedImpulse(uint32 a, const SubShapeID &sa, uint32 b, const SubShapeID &sb)
{
	auto &mgr = gSys->*open(TagContacts {}); auto &caches = mgr.*open(TagCache {}); auto &cache = caches[(mgr.*open(TagWrite {})) ^ 1];
	const SubShapeIDPair key(BodyID(a), sa, BodyID(b), sb); const auto *kv = cache.Find(key, key.GetHash()); if (!kv) return -1; const auto &mf = kv->GetValue(); if (mf.mFlags.load() & 2) return -2;
	float l = 0; for (uint i = 0; i < mf.mNumContactPoints; ++i) l += mf.mContactPoints[i].mNonPenetrationLambda; return l;
}
static void settleEvents()
{
	uint o = gEvOut; for (uint i = gEvOut; i < gEvN; ++i)
	{
		Ev &e = gEv[i]; if (e.lam < 0) { if (e.flags & E_SENSOR) e.lam = e.est; else { const float l = appliedImpulse(e.a, e.sa, e.b, e.sb); if (l == -2) { e.lam = e.est; e.flags |= E_CCD; } else if (l > 0) e.lam = l; else if (++e.tries >= 3) continue; } }
		if (o != i) gEv[o] = e; ++o;
	}
	gEvN = o; for (uint i = 0; i < gScrN; ++i) if (gScr[i].lam == 0) gScr[i].lam = max(0.0f, appliedImpulse(gScr[i].a, gScr[i].sa, gScr[i].b, gScr[i].sb));
}
static void applyKicks() { for (uint i = 0; i < gKickN; ++i) { Body *b = bodyOf(gKick[i].b); if (b && b->IsDynamic() && b->IsInBroadPhase()) gBI->AddImpulse(b->GetID(), gKick[i].j, RVec3(gKick[i].p)); } gKickN = 0; }
static void checkJoints();
struct SubStep final : PhysicsStepListener { void OnStep(const PhysicsStepListenerContext &c) override { if (!c.mIsFirstStep) { settleEvents(); applyKicks(); checkJoints(); } } };
static SubStep gSub;

// ------------------------------------------------------------------ joints
/// load, turn: N·s and N·m·s carried in this tick (sum of the sub-steps, stays while the bodies sleep); over: load that broke it (the joint is off, removed after the step)
struct Joint { Ref<TwoBodyConstraint> c; uint32 a = 0, b = 0; float brk = 0, brkT = 0, over = 0, load = 0, turn = 0; uint8 type = 0; bool live = false; uint16 gen = 1; };
static Array<Joint> gJ; static Array<uint32> gJFree; static uint gJLive = 0; static uint32 gBrokenJ[256]; static float gBrokenL[256]; static uint gBrokenN = 0;
/// joint handles: index + 1 | generation << 16, so that an old handle never touches a new joint
static uint32 jointId(uint k) { return (k + 1) | (uint32(gJ[k].gen) << 16); }
static Joint *jointOf(uint32 h) { const uint k = (h & 0xffff) - 1; return k < gJ.size() && gJ[k].c && gJ[k].gen == (h >> 16) ? &gJ[k] : nullptr; }
enum { J_FIXED = 0, J_HINGE = 1, J_BALL = 2, J_SLIDER = 3, J_DISTANCE = 4, J_SWING = 5 };
static void jointLoad(const Joint &j, float &pos, float &rot)
{
	const TwoBodyConstraint *c = j.c; pos = rot = 0; switch (j.type)
	{
	case J_FIXED: pos = static_cast<const FixedConstraint *>(c)->GetTotalLambdaPosition().Length(); rot = static_cast<const FixedConstraint *>(c)->GetTotalLambdaRotation().Length(); break;
	case J_HINGE: { const HingeConstraint *h = static_cast<const HingeConstraint *>(c); pos = h->GetTotalLambdaPosition().Length(); const Vector<2> r = h->GetTotalLambdaRotation(); rot = sqrtf(r[0] * r[0] + r[1] * r[1]) + fabsf(h->GetTotalLambdaRotationLimits()); break; }
	case J_BALL: pos = static_cast<const PointConstraint *>(c)->GetTotalLambdaPosition().Length(); break;
	case J_SLIDER: { const SliderConstraint *h = static_cast<const SliderConstraint *>(c); const Vector<2> r = h->GetTotalLambdaPosition(); pos = sqrtf(r[0] * r[0] + r[1] * r[1]) + fabsf(h->GetTotalLambdaPositionLimits()); rot = h->GetTotalLambdaRotation().Length(); break; }
	case J_DISTANCE: pos = fabsf(static_cast<const DistanceConstraint *>(c)->GetTotalLambdaPosition()); break;
	case J_SWING: { const SwingTwistConstraint *h = static_cast<const SwingTwistConstraint *>(c); pos = h->GetTotalLambdaPosition().Length(); rot = fabsf(h->GetTotalLambdaTwist()) + fabsf(h->GetTotalLambdaSwingY()) + fabsf(h->GetTotalLambdaSwingZ()); break; }
	}
}
static void freeJoint(uint k) { Joint &j = gJ[k]; if (!j.c) return; gSys->RemoveConstraint(j.c); for (uint32 id : { j.a, j.b }) if (Body *b = bodyOf(id)) { Ext &x = X(*b); if (x.joints) --x.joints; if (!b->IsStatic() && b->IsInBroadPhase()) gBI->ActivateBody(b->GetID()); } const uint16 gen = uint16(j.gen >= 0x7ffe ? 1 : j.gen + 1); j = Joint(); j.gen = gen; gJFree.push_back(k); --gJLive; }
/// joints of a body that is out of the world (enable false, add disabled) pause: the solver would wake a body that is not in the broad phase, and that ends in a crash
static void pauseJoints(uint32 id)
{
	const Body *me = bodyOf(id); if (!me || !X(*me).joints) return;
	for (Joint &j : gJ) if (j.c && (j.a == id || j.b == id)) { bool on = true; for (uint32 q : { j.a, j.b }) if (const Body *b = bodyOf(q)) on &= b->IsStatic() || b->IsInBroadPhase(); if (on && !j.c->GetEnabled()) j.c->ResetWarmStart(); j.c->SetEnabled(on); }
}
API void g_joint_free(uint32 k) { if (jointOf(k)) freeJoint((k & 0xffff) - 1); }
/// io: 0 pos3, 3 axis3, 6 normal axis3, 9 min, 10 max (1e9 = none), 11 break impulse, 12 break torque impulse, 13 friction, 14 limit spring Hz, 15 limit damping, 16 swing half angle normal, 17 swing half angle plane, 18 second point3 (distance), swing-twist only: u24 flags 1 = twist axis and plane axis of body a are given separately at 25 and 28 (limits relative to another pose than the present one), 2 = round cone instead of pyramid
API uint32 g_joint(int type, uint32 a, uint32 b)
{
	Body *A = bodyOf(a), *B = bodyOf(b); if (!A && !B) return 0; if (!A) { A = &Body::sFixedToWorld; } if (!B) { B = &Body::sFixedToWorld; } float *p = gIO; for (int i = 6; i < 18; ++i) p[i] = i == 9 || i == 10 ? (p[i] != p[i] ? 1e9f : Clamp(p[i], -1e9f, 1e9f)) : fin(p[i], 0, i > 10 ? 0 : -1e9f, 1e9f); if (type == J_DISTANCE && p[9] < 1e8f && p[10] < 1e8f) p[9] = min(p[9], p[10]); const RVec3 at(V(p)); const Vec3 ax = unit(p[3], p[4], p[5]); Vec3 nx = V(p + 6); if (A == B) return 0; nx = (nx - ax * nx.Dot(ax)); nx = nx.LengthSq() > 1e-6f ? nx.Normalized() : ax.GetNormalizedPerpendicular();
	const bool lim = p[9] < 1e8f && p[10] < 1e8f; Ref<TwoBodyConstraint> c; const SpringSettings spring(ESpringMode::FrequencyAndDamping, p[14], p[15]);
	switch (type)
	{
	case J_FIXED: { FixedConstraintSettings s; s.mAutoDetectPoint = true; c = s.Create(*A, *B); break; }
	case J_BALL: { PointConstraintSettings s; s.mPoint1 = s.mPoint2 = at; c = s.Create(*A, *B); break; }
	case J_DISTANCE: { DistanceConstraintSettings s; s.mPoint1 = at; s.mPoint2 = RVec3(V(p + 18)); s.mMinDistance = p[9] < 1e8f ? p[9] : -1; s.mMaxDistance = p[10] < 1e8f ? p[10] : -1; s.mLimitsSpringSettings = spring; c = s.Create(*A, *B); break; }
	case J_HINGE: { HingeConstraintSettings s; s.mPoint1 = s.mPoint2 = at; s.mHingeAxis1 = s.mHingeAxis2 = ax; s.mNormalAxis1 = s.mNormalAxis2 = nx; if (lim) { s.mLimitsMin = Clamp(p[9], -JPH_PI, 0.0f); s.mLimitsMax = Clamp(p[10], 0.0f, JPH_PI); } s.mMaxFrictionTorque = p[13]; s.mLimitsSpringSettings = spring; c = s.Create(*A, *B); break; }
	case J_SLIDER: { SliderConstraintSettings s; s.mPoint1 = s.mPoint2 = at; s.mSliderAxis1 = s.mSliderAxis2 = ax; s.mNormalAxis1 = s.mNormalAxis2 = nx; if (lim) { s.mLimitsMin = min(p[9], 0.0f); s.mLimitsMax = max(p[10], 0.0f); } s.mMaxFrictionForce = p[13]; s.mLimitsSpringSettings = spring; c = s.Create(*A, *B); break; }
	default: { SwingTwistConstraintSettings s; s.mPosition1 = s.mPosition2 = at; s.mTwistAxis1 = s.mTwistAxis2 = ax; s.mPlaneAxis1 = s.mPlaneAxis2 = nx; s.mTwistMinAngle = p[9]; s.mTwistMaxAngle = p[10]; s.mNormalHalfConeAngle = p[16]; s.mPlaneHalfConeAngle = p[17]; s.mMaxFrictionTorque = p[13]; const uint32 fl = U(0)[24]; s.mSwingType = fl & 2 ? ESwingType::Cone : ESwingType::Pyramid; if (fl & 1) { s.mTwistAxis1 = V(p + 25).NormalizedOr(ax); const Vec3 q = V(p + 28); s.mPlaneAxis1 = (q - s.mTwistAxis1 * q.Dot(s.mTwistAxis1)).NormalizedOr(nx); } c = s.Create(*A, *B); break; }
	}
	uint k; if (gJFree.empty()) { k = gJ.size(); if (k >= 0xfffe) return 0; gJ.push_back(Joint()); } else { k = gJFree.back(); gJFree.pop_back(); }
	Joint &j = gJ[k]; j.c = c; j.a = a; j.b = b; j.brk = p[11]; j.brkT = p[12]; j.type = uint8(type); ++gJLive; gSys->AddConstraint(c); for (Body *q : { A, B }) if (q != &Body::sFixedToWorld) { ++X(*q).joints; if (!q->IsStatic()) { if (q->IsInBroadPhase()) gBI->ActivateBody(q->GetID()); else pauseJoints(q->GetID().GetIndexAndSequenceNumber()); } }
	return jointId(k);
}
/// mode 0 off, 1 velocity, 2 position; limit = max force (N) or torque (N·m)
API void g_joint_motor(uint32 k, int mode, float target, float limit, float freq, float damp)
{
	Joint *jp = jointOf(k); if (!jp || !(fabsf(target) < 1e9f)) return; limit = fin(limit, 1e5f, 0, 1e9f); freq = fin(freq, 4, 0.01f, 60); damp = fin(damp, 1, 0, 100); Joint &j = *jp; const EMotorState st = mode == 0 ? EMotorState::Off : mode == 1 ? EMotorState::Velocity : EMotorState::Position;
	bool news = false; const auto tune = [&](MotorSettings &m, EMotorState now) { news = now != st || (mode != 0 && (m.mSpringSettings.mFrequency != freq || m.mSpringSettings.mDamping != damp || m.mMaxForceLimit != limit)); m = MotorSettings(freq, damp, limit, limit); };
	if (j.type == J_HINGE) { HingeConstraint *h = static_cast<HingeConstraint *>(j.c.GetPtr()); tune(h->GetMotorSettings(), h->GetMotorState()); h->SetMotorState(st); const auto goal = [&]() { return mode == 1 ? h->GetTargetAngularVelocity() : h->GetTargetAngle(); }; const float was = goal(); if (mode == 1) h->SetTargetAngularVelocity(target); else h->SetTargetAngle(target); news |= fabsf(goal() - was) > 1e-5f; }
	else if (j.type == J_SLIDER) { SliderConstraint *h = static_cast<SliderConstraint *>(j.c.GetPtr()); tune(h->GetMotorSettings(), h->GetMotorState()); h->SetMotorState(st); const auto goal = [&]() { return mode == 1 ? h->GetTargetVelocity() : h->GetTargetPosition(); }; const float was = goal(); if (mode == 1) h->SetTargetVelocity(target); else h->SetTargetPosition(target); news |= fabsf(goal() - was) > 1e-5f; }
	else return; if (news) /* a spring that is told every tick what it does already may come to rest */ for (uint32 id : { j.a, j.b }) if (Body *b = bodyOf(id)) if (!b->IsStatic() && b->IsInBroadPhase()) gBI->ActivateBody(b->GetID());
}
/// ragdoll joint: target rotation of body b in the frame of body a, stiffness N·m/rad, damping N·m·s/rad, torque limit; torque 0 = limp
API void g_joint_drive(uint32 k, float x, float y, float z, float w, float stiff, float damp, float torque)
{
	Joint *jp = jointOf(k); if (!jp || jp->type != J_SWING) return; stiff = fin(stiff, 0, 0, 1e7f); damp = fin(damp, 0, 0, 1e6f); torque = fin(torque, 0, 0, 1e7f); SwingTwistConstraint *h = static_cast<SwingTwistConstraint *>(jp->c.GetPtr());
	if (torque <= 0) { h->SetSwingMotorState(EMotorState::Off); h->SetTwistMotorState(EMotorState::Off); return; }
	MotorSettings ms; ms.mSpringSettings = SpringSettings(ESpringMode::StiffnessAndDamping, stiff, damp); ms.SetTorqueLimit(torque); h->GetSwingMotorSettings() = ms; h->GetTwistMotorSettings() = ms; h->SetSwingMotorState(EMotorState::Position); h->SetTwistMotorState(EMotorState::Position); const float q[4] = { x, y, z, w }; h->SetTargetOrientationBS(Q(q));
}
API void g_joint_friction(uint32 k, float f) { Joint *jp = jointOf(k); if (!jp) return; f = fin(f, 0, 0, 1e9f); Joint &j = *jp; if (j.type == J_SWING) static_cast<SwingTwistConstraint *>(j.c.GetPtr())->SetMaxFrictionTorque(f); else if (j.type == J_HINGE) static_cast<HingeConstraint *>(j.c.GetPtr())->SetMaxFrictionTorque(f); else if (j.type == J_SLIDER) static_cast<SliderConstraint *>(j.c.GetPtr())->SetMaxFrictionForce(f); }
/// current angle (hinge) or offset (slider), io[0] load impulse, io[1] torque impulse
API float g_joint_state(uint32 k) { const Joint *jp = jointOf(k); if (!jp) return 0; const Joint &j = *jp; if (j.type == J_SWING) jointLoad(j, gIO[0], gIO[1]); else { gIO[0] = j.load; gIO[1] = j.turn; } return j.type == J_HINGE ? static_cast<const HingeConstraint *>(j.c.GetPtr())->GetCurrentAngle() : j.type == J_SLIDER ? static_cast<const SliderConstraint *>(j.c.GetPtr())->GetCurrentPosition() : 0; }
API void *g_joint_ptr(uint32 k) { Joint *j = jointOf(k); return j ? static_cast<void *>(j->c.GetPtr()) : nullptr; }
API void g_joint_steps(uint32 k, uint vel, uint pos) { if (Joint *j = jointOf(k)) { j->c->SetNumVelocityStepsOverride(vel); j->c->SetNumPositionStepsOverride(pos); } }
/// after every collision sub-step, because a blow shows only in the one it falls into
static void checkJoints()
{
	if (!gJLive) return; for (uint k = 0; k < gJ.size(); ++k)
	{
		Joint &j = gJ[k]; if (!j.c || j.type == J_SWING || j.over > 0 || !(j.live || j.c->IsActive())) continue; float l, t; jointLoad(j, l, t); j.load += l; j.turn += t;
		if ((j.brk > 0 && j.load > j.brk) || (j.brkT > 0 && j.turn > j.brkT)) { j.over = max(j.load, j.turn); j.c->SetEnabled(false); }
	}
}
static void breakJoints()
{
	if (!gJLive) return; checkJoints(); for (uint k = 0; k < gJ.size(); ++k) if (gJ[k].c && gJ[k].over > 0) { if (gBrokenN < 256) { gBrokenJ[gBrokenN] = jointId(k); gBrokenL[gBrokenN++] = gJ[k].over; } freeJoint(k); }
}
// collision groups (parts of one ragdoll)
API GroupFilterTable *g_group(uint n) { GroupFilterTable *t = new GroupFilterTable(n); t->AddRef(); return t; }
API void g_group_off(GroupFilterTable *t, uint a, uint b) { t->DisableCollision(a, b); }
API void g_group_free(GroupFilterTable *t) { t->Release(); }
API void g_group_set(uint32 id, GroupFilterTable *t, uint32 group, uint32 sub) { if (Body *b = bodyOf(id)) b->SetCollisionGroup(CollisionGroup(t, group, sub)); }

// ------------------------------------------------------------------ shapes: flat float programs
enum { S_BOX = 1, S_SPHERE, S_CAPSULE, S_CYLINDER, S_HULL, S_COMPOUND, S_REF, S_TAPER, S_COM, S_SCALED, S_EMPTY };
static uint gShapeErr = 0;
static ShapeRefC boxAround(const Array<Vec3> &p) { Vec3 a = Vec3::sReplicate(1e9f), b = -a; for (const Vec3 &q : p) { a = Vec3::sMin(a, q); b = Vec3::sMax(b, q); } const Vec3 h = Vec3::sMax((b - a) * 0.5f, Vec3::sReplicate(0.004f)); ShapeRefC s = new BoxShape(h, min(0.02f, h.ReduceMin() * 0.3f)); const Vec3 c = (a + b) * 0.5f; return c.LengthSq() < 1e-10f ? s : ShapeRefC(new RotatedTranslatedShape(c, Quat::sIdentity(), s)); }
static ShapeRefC build(const float *&p, uint8 *partSurface)
{
	const int op = int(*p++); switch (op)
	{
	case S_BOX: { const Vec3 h(len(p[0]), len(p[1]), len(p[2])); p += 3; return new BoxShape(h, min(0.03f, h.ReduceMin() * 0.3f)); }
	case S_SPHERE: { const float r = len(*p++); return new SphereShape(r); }
	case S_CAPSULE: { const float h = fin(p[0], 0, 0, 4000), r = len(p[1]); p += 2; if (h < 0.001f) return new SphereShape(r); return new CapsuleShape(h, r); }
	case S_CYLINDER: { const float h = len(p[0]), r = len(p[1]); p += 2; return new CylinderShape(h, r, min(0.03f, min(h, r) * 0.3f)); }
	case S_TAPER: { const float h = len(p[0]), r1 = len(p[1]), r2 = len(p[2]); p += 3; if (fabsf(r1 - r2) < 1e-3f) return new CapsuleShape(max(h, 0.001f), r1); const auto r = TaperedCapsuleShapeSettings(max(h, 0.001f), r1, r2).Create(); if (r.IsValid()) return r.Get(); return new CapsuleShape(max(h, 0.001f), max(r1, r2)); }
	case S_HULL:
	{
		const uint n = uint(*p++); Array<Vec3> pts; pts.reserve(n); for (uint i = 0; i < n; ++i, p += 3) { const Vec3 q = V(p); if (q.LengthSq() < 1.6e7f) pts.push_back(q); }
		if (pts.size() > 3) { ConvexHullShapeSettings s(pts, 0.012f); const auto r = s.Create(); if (r.IsValid()) return r.Get(); } ++gShapeErr; return pts.empty() ? ShapeRefC(new SphereShape(0.01f)) : boxAround(pts);
	}
	case S_COMPOUND:
	{
		const uint n = uint(*p++); StaticCompoundShapeSettings s; ShapeRefC one; for (uint i = 0; i < n; ++i) { const uint8 surf = uint8(p[0]); const Vec3 t = finV(p + 1, 4000); const Quat q = Q(p + 4); p += 8; ShapeRefC c = build(p, nullptr); if (!c) continue; one = c; if (n == 1 && partSurface) *partSurface = surf; s.AddShape(t, q, c, i | (uint32(surf) << 24)); }
		if (s.mSubShapes.empty()) return new EmptyShape(); if (s.mSubShapes.size() == 1) { const auto &u = s.mSubShapes[0]; return u.mPosition.LengthSq() < 1e-10f && u.mRotation.IsClose(Quat::sIdentity()) ? one : ShapeRefC(new RotatedTranslatedShape(u.mPosition, u.mRotation, one)); }
		const auto r = s.Create(); if (r.IsValid()) return r.Get(); ++gShapeErr; return new EmptyShape();
	}
	case S_REF: { uint32 v; memcpy(&v, p++, 4); if (!v) return new EmptyShape(); return reinterpret_cast<const Shape *>(v); }
	case S_COM: { const Vec3 o = finV(p, 100); p += 3; ShapeRefC c = build(p, partSurface); return new OffsetCenterOfMassShape(c, o); }
	case S_SCALED: { Vec3 k; for (int i = 0; i < 3; ++i) { const float v = fin(p[i], 1, -1000, 1000); k.SetComponent(i, fabsf(v) < 1e-3f ? 1e-3f : v); } p += 3; ShapeRefC c = build(p, partSurface); const auto r = c->ScaleShape(k); if (r.IsValid()) return r.Get(); ++gShapeErr; return c; }
	default: return new EmptyShape();
	}
}
// equal programs share one shape (thousands of identical props and parked cars)
struct Cached { ShapeRefC s; Array<float> prog; uint8 surf; };
static UnorderedMap<uint64, Cached> gShapes; static uint gShapeSweep = 2048;
static ShapeRefC shapeOf(const float *p, uint len, uint8 &surf)
{
	surf = 0; const uint64 h = HashBytes(p, len * 4, 0x8422d); auto it = gShapes.find(h); if (it != gShapes.end() && it->second.prog.size() == len && memcmp(it->second.prog.data(), p, len * 4) == 0) { surf = it->second.surf; return it->second.s; }
	const float *q = p; Cached c; c.surf = 0; c.s = build(q, &c.surf); c.prog.assign(p, p + len); surf = c.surf; ShapeRefC r = c.s;
	if (len > 1 && int(p[0]) != S_REF) { if (gShapes.size() > gShapeSweep) { Array<uint64> dead; for (auto &kv : gShapes) if (kv.second.s->GetRefCount() == 1) dead.push_back(kv.first); for (uint64 k : dead) gShapes.erase(k); gShapeSweep = max(2048u, uint(gShapes.size()) * 2); } gShapes[h] = std::move(c); }
	return r;
}
API const Shape *g_shape(const float *p, uint len) { uint8 s; ShapeRefC r = shapeOf(p, len, s); r->AddRef(); return r.GetPtr(); }
API void g_shape_ref(const Shape *s) { if (s) s->AddRef(); }
API void g_shape_free(const Shape *s) { if (s) s->Release(); }
API float g_shape_info(const Shape *s) { if (!s) { memset(gIO, 0, 36); return 0; } const AABox b = s->GetLocalBounds(); put(gIO, b.mMin); put(gIO + 3, b.mMax); put(gIO + 6, s->GetCenterOfMass()); return s->GetVolume(); }
struct MemIn final : StreamIn { const uint8 *p; size_t n, o = 0; bool bad = false; MemIn(const uint8 *d, size_t l) : p(d), n(l) { } void ReadBytes(void *d, size_t l) override { if (o + l > n) { bad = true; memset(d, 0, l); return; } memcpy(d, p + o, l); o += l; } bool IsEOF() const override { return bad; } bool IsFailed() const override { return bad; } };
/// shape from the bytes a cook worker made (Shape::SaveWithChildren)
API const Shape *g_restore(const uint8 *p, uint n) { MemIn in(p, n); Shape::IDToShapeMap sm; Shape::IDToMaterialMap mm; const auto r = Shape::sRestoreWithChildren(in, sm, mm); if (!r.IsValid() || in.bad) return nullptr; ShapeRefC s = r.Get(); s->AddRef(); return s.GetPtr(); }
/// synchronous mesh build (fallback and small meshes). surf = per triangle or null
API const Shape *g_mesh(const float *pos, uint nv, const uint32 *idx, uint nt, const uint8 *surf)
{
	MeshShapeSettings s; s.mTriangleVertices.resize(nv); memcpy(s.mTriangleVertices.data(), pos, nv * 12); s.mIndexedTriangles.reserve(nt); for (uint i = 0; i < nt; ++i) { const uint32 a = idx[i * 3], b = idx[i * 3 + 1], c = idx[i * 3 + 2]; if (a < nv && b < nv && c < nv) s.mIndexedTriangles.push_back(IndexedTriangle(a, b, c, 0, i | (surf ? uint32(surf[i]) << 24 : 0))); }
	s.mPerTriangleUserData = true; s.mMaxTrianglesPerLeaf = 6; s.mBuildQuality = MeshShapeSettings::EBuildQuality::FavorBuildSpeed; s.Sanitize(); if (s.mIndexedTriangles.empty()) return nullptr; const auto r = s.Create(); if (!r.IsValid()) return nullptr; ShapeRefC c = r.Get(); c->AddRef(); return c.GetPtr();
}

// ------------------------------------------------------------------ bodies
static void readPose(const Body &b, float *o) { put(o, Vec3(b.GetPosition())); o[3] = 0; b.GetRotation().StoreFloat4(reinterpret_cast<Float4 *>(o + 4)); }
static void snap(const Body &b) { const uint i = b.GetID().GetIndex(); readPose(b, gCur + i * 8); memcpy(gPrev + i * 8, gCur + i * 8, 32); }
/// submerged part of a shape below a plane, in the frame of the body's centre of mass (tv = whole volume, sv = under water, c = sum of volume times place)
struct Soak { float tv = 0, sv = 0; Vec3 c = Vec3::sZero(); };
/// a round part around its Y axis (radius a at y0, b at y1) as a twelve sided prism of the same volume. Jolt takes the bounding box for everything round: drums and bottles would float too high and a raft on drums would lie askew
static void turned(Mat44Arg m, float y0, float y1, float a, float b, const Plane &w, Soak &o)
{
	constexpr int N = 12; static float cs[N * 2]; if (cs[0] == 0) for (int i = 0; i < N; ++i) { const float t = 2 * JPH_PI * float(i) / N; cs[i * 2] = 1.02333f * cosf(t); cs[i * 2 + 1] = 1.02333f * sinf(t); }
	const float h = y1 - y0, q = a * a + a * b + b * b, v = JPH_PI * h * q / 3, R = 0.5f * h + 1.03f * max(a, b); if (!(v > 0)) return; o.tv += v; const float d = w.SignedDistance(m * Vec3(0, 0.5f * (y0 + y1), 0)); if (d >= R) return;
	const Vec3 mid = m * Vec3(0, y0 + h * (a * a + 2 * a * b + 3 * b * b) / (4 * q), 0); if (d <= -R) { o.sv += v; o.c += v * mid; return; }
	Vec3 p[N * 2]; for (int i = 0; i < N; ++i) { p[i] = Vec3(cs[i * 2] * a, y0, cs[i * 2 + 1] * a); p[N + i] = Vec3(cs[i * 2] * b, y1, cs[i * 2 + 1] * b); }
	PolyhedronSubmergedVolumeCalculator::Point buf[N * 2]; PolyhedronSubmergedVolumeCalculator k(m, p, sizeof(Vec3), N * 2, w, buf); if (k.AreAllAbove()) return; if (k.AreAllBelow()) { o.sv += v; o.c += v * mid; return; }
	for (int i = 0; i < N; ++i) { const int j = (i + 1) % N; k.AddFace(i, N + i, N + j); k.AddFace(i, N + j, j); if (i > 0 && j > 0) { k.AddFace(N, N + j, N + i); k.AddFace(0, i, j); } }
	float sv; Vec3 c; k.GetResult(sv, c); if (sv > 0) { sv = min(sv, v); o.sv += sv; o.c += sv * c; }
}
static void soak(const Shape *s, Mat44Arg m, Vec3Arg k, const Plane &w, Soak &o)
{
	const Vec3 u = k.Abs(); switch (s->GetSubType())
	{
	case EShapeSubType::StaticCompound: case EShapeSubType::MutableCompound: for (const CompoundShape::SubShape &c : static_cast<const CompoundShape *>(s)->GetSubShapes()) soak(c.mShape, m * c.GetLocalTransformNoScale(k), c.TransformScale(k), w, o); return;
	case EShapeSubType::RotatedTranslated: { const auto *r = static_cast<const RotatedTranslatedShape *>(s); soak(r->GetInnerShape(), m * Mat44::sRotation(r->GetRotation()), r->TransformScale(k), w, o); return; }
	case EShapeSubType::OffsetCenterOfMass: { const auto *r = static_cast<const OffsetCenterOfMassShape *>(s); soak(r->GetInnerShape(), m.PreTranslated(-k * r->GetOffset()), k, w, o); return; }
	case EShapeSubType::Scaled: { const auto *r = static_cast<const ScaledShape *>(s); soak(r->GetInnerShape(), m, k * r->GetScale(), w, o); return; }
	case EShapeSubType::Cylinder: { const auto *c = static_cast<const CylinderShape *>(s); const float h = c->GetHalfHeight() * u.GetY(), r = c->GetRadius() * u.GetX(); turned(m, -h, h, r, r, w, o); return; }
	case EShapeSubType::Capsule: { const auto *c = static_cast<const CapsuleShape *>(s); const float r = c->GetRadius() * u.GetX(), h = c->GetHalfHeightOfCylinder() * u.GetX() + r * (2.0f / 3); turned(m, -h, h, r, r, w, o); return; } // round ends as a longer cylinder
	case EShapeSubType::TaperedCapsule: { const auto *c = static_cast<const TaperedCapsuleShape *>(s); float a = c->GetBottomRadius() * u.GetX(), b = c->GetTopRadius() * u.GetX(); const float h = c->GetHalfHeight() * u.GetX(), y = 0.5f * (a - b), z = k.GetY() < 0 ? -1.0f : 1.0f; if (z > 0) turned(m, y - h - a * (2.0f / 3), y + h + b * (2.0f / 3), a, b, w, o); else turned(m, -y - h - b * (2.0f / 3), -y + h + a * (2.0f / 3), b, a, w, o); return; }
	default: { float t = 0, v = 0; Vec3 c = Vec3::sZero(); s->GetSubmergedVolume(m, k, w, t, v, c); o.tv += t; if (v > 0) { o.sv += v; o.c += v * c; } }
	}
}
static uint partsOf(const Shape *s) { for (int i = 0; i < 6; ++i) switch (s->GetSubType()) { case EShapeSubType::StaticCompound: case EShapeSubType::MutableCompound: return static_cast<const CompoundShape *>(s)->GetNumSubShapes(); case EShapeSubType::RotatedTranslated: case EShapeSubType::OffsetCenterOfMass: case EShapeSubType::Scaled: s = static_cast<const DecoratedShape *>(s)->GetInnerShape(); break; default: return 1; } return 1; }
/// how much a thing can float at best: weight of the water it displaces against its own, by material. Closed (one or two parts: drums, bottles, balls, boxes): the shape is the volume, but solid stuff sinks whatever the size of its model and wood takes in water. Open (chairs, frames, crates): the collision parts are thicker than the material and hold no air
static float floats(int s, uint parts, float thin)
{
	if ((s == 8 || s == 9) && thin < 0.024f) return 0.5f; // tools, weapons, phones, panes: metal and glass of that thickness have no hollow
	//                               none  asph   conc   tile   stone  brick plaster wood metal glass grass soil   sand   gravel water carpet fabric plastic flesh foliage ceramic paper rubber adobe
	static const float shut[24] = { 60, 0.45f, 0.45f, 0.47f, 0.41f, 0.6f, 0.9f, 2.4f, 60, 60, 1, 0.68f, 0.64f, 0.6f, 60, 1.3f, 5, 60, 60, 1.6f, 0.54f, 5, 60, 0.68f }, open[24] = { 2.2f, 0.45f, 0.45f, 0.47f, 0.41f, 0.6f, 0.9f, 1.6f, 0.3f, 0.4f, 1, 0.68f, 0.64f, 0.6f, 1, 1.3f, 1.3f, 1.12f, 1.02f, 1.6f, 0.54f, 1.3f, 1.2f, 0.68f };
	return (parts > 2 ? open : shut)[s > 0 && s < 24 ? s : 0];
}
static void initExt(const Body &b, float mass, int surface)
{
	Ext &x = X(b); x = Ext(); x.flags = X_LIVE; x.surface = uint8(surface); x.fric = x.rest = -1; x.mass = mass; const Vec3 e = b.GetShape()->GetLocalBounds().GetSize(); x.size = e.ReduceMin() * 0.5f; const float A = (e.GetX() * e.GetY() + e.GetY() * e.GetZ() + e.GetX() * e.GetZ()) / 3.0f; Soak k; soak(b.GetShape(), Mat44::sIdentity(), Vec3::sOne(), Plane(Vec3::sAxisY(), -1e6f), k); const float vol = k.tv, fill = vol / max(1e-9f, e.GetX() * e.GetY() * e.GetZ()); x.air = mass > 0 ? 0.66f * A / mass * Clamp(0.34f + (fill - 0.524f) * 1.387f, 0.3f, 1.0f) : 0;
	x.buoy = mass > 0 && vol > 0 ? Clamp(1025.0f * vol / mass, 0.05f, layerOf(b) == L_VEHICLE ? 60.0f : floats(surface, partsOf(b.GetShape()), x.size)) : 1.0f; x.tHit = x.tScrape = x.tLoad = gTick - 1000;
}
// A Jolt ID with index 0 and a wrapped 8-bit sequence is valid, but our
// caller uses 0 for failure, missing support and the static world. Advance
// that one sequence before the body is exposed or added to the broad phase.
// Retain the shape and the allocation, including for character proxies.
static Body *createGameBody(const BodyCreationSettings &settings)
{
	Body *b = gBI->CreateBody(settings);
	if (!b || b->GetID().GetIndexAndSequenceNumber() != 0) return b;
	const BodyID id = b->GetID();
	b = gBI->UnassignBodyID(id);
	if (!b) return nullptr;
	if (gBI->AssignBodyID(b)) return b;
	gBI->DestroyBodyWithoutID(b);
	return nullptr;
}
/// io: 0 pos3, 3 quat4, 7 vel3, 10 angvel3, 13 mass (<=0 from density), 14 friction, 15 restitution (<0 = by surface), 16 lin damping, 17 ang damping, 18 gravity factor, 19 surface, 20 break impulse, 21 aero factor (<0 = from size), 24 shape program…
/// u32: 22 object layer, 23 flags: 1 ccd, 2 asleep, 4 sensor, 8 never sleep, 16 silent, 32 ask before break, 64 not added yet, 128 keep internal edges, 256 no auto ccd ; motion 0 static 1 kinematic 2 dynamic
/// very long or flat bodies: the solver of the principal axes loses the small ones, and one infinite number there makes the first hit a NaN
static void soundInertia(Body &b)
{
	if (!b.IsDynamic()) return; MotionProperties *mp = b.GetMotionPropertiesUnchecked(); const Vec3 d = mp->GetInverseInertiaDiagonal(); if (d.ReduceMin() >= 0 && d.LengthSq() < 1e30f && d.LengthSq() > 0 && mp->GetInertiaRotation().IsNormalized(0.01f)) return;
	const float r = max(0.01f, b.GetShape()->GetLocalBounds().GetSize().Length() * 0.5f); mp->SetInverseInertia(Vec3::sReplicate(2.5f * mp->GetInverseMassUnchecked() / (r * r)), Quat::sIdentity());
}
API uint32 g_add(int motion, uint len)
{
	const float *p = gIO; const uint32 fl = U(0)[23]; uint8 ps = 0; ShapeRefC sh = shapeOf(p + 24, len, ps); const int surface = ps ? ps : int(p[19]);
	if (motion == 2 && sh->GetType() != EShapeType::Empty && sh->MustBeStatic()) { const AABox bb = sh->GetLocalBounds(); const Vec3 h = Vec3::sMax(bb.GetExtent(), Vec3::sReplicate(0.01f)); sh = new RotatedTranslatedShape(bb.GetCenter(), Quat::sIdentity(), new BoxShape(h, min(0.03f, h.ReduceMin() * 0.3f))); ++gShapeErr; } // triangle meshes cannot move by themselves: their box does
	if (motion != 0 && !(fl & 4) && sh->GetLocalBounds().GetSize().ReduceMax() > 300.0f) { ++gShapeErr; return 0; } // a moving thing of that size is a mistake, and it would touch (and wake) the whole city
	BodyCreationSettings s(sh, RVec3(V(p)), Q(p + 3), motion == 0 ? EMotionType::Static : motion == 1 ? EMotionType::Kinematic : EMotionType::Dynamic, U(0)[22]);
	const float vol = sh->GetVolume(); const float own = fin(p[13], 0, 0, 1e8f); float mass = own > 0 ? max(own, 1e-5f) : Clamp(vol * gDens[surface & (NSURF - 1)], 0.01f, 1e8f); if (motion == 0 && own <= 0) mass = min(mass, 2000.0f);
	const bool empty = sh->GetType() == EShapeType::Empty || sh->GetType() == EShapeType::Mesh;
	s.mAllowDynamicOrKinematic = !empty; s.mOverrideMassProperties = empty ? EOverrideMassProperties::MassAndInertiaProvided : EOverrideMassProperties::CalculateInertia; s.mMassPropertiesOverride.mMass = mass; if (empty) s.mMassPropertiesOverride.mInertia = Mat44::sScale(mass);
	s.mLinearDamping = fin(p[16], 0.015f, 0, 60); s.mAngularDamping = fin(p[17], 0.08f, 0, 60); s.mGravityFactor = fin(p[18], 1, -100, 100); s.mMaxLinearVelocity = 320; s.mMaxAngularVelocity = 80; s.mIsSensor = (fl & 4) != 0; s.mAllowSleeping = !(fl & 8); s.mLinearVelocity = finV(p + 7, 320); s.mAngularVelocity = finV(p + 10, 80); s.mEnhancedInternalEdgeRemoval = (fl & 128) != 0;
	const float mn = sh->GetInnerRadius(); const bool fast = !(fl & 256) && motion == 2 && s.mLinearVelocity.Length() * gDt > 0.8f * max(0.01f, mn); if ((fl & 1) || fast) s.mMotionQuality = EMotionQuality::LinearCast;
	Body *b = createGameBody(s); if (!b) return 0; initExt(*b, motion == 1 && own <= 0 ? 75.0f : mass, surface); Ext &x = X(*b); x.fric = fin(p[14], -1, -1, 100); x.rest = fin(p[15], -1, -1, 1); x.brk = fin(p[20], 0, 0, 1e9f); if (p[21] >= 0) x.air = fin(p[21], 0, 0, 1000); if (fl & 16) x.flags |= X_SILENT; if (fl & 32) x.flags |= X_ASK; if (fast && !(fl & 1)) x.flags |= X_AUTOCCD; if (!empty) soundInertia(*b); snap(*b);
	if (!(fl & 64)) gBI->AddBody(b->GetID(), motion == 0 || ((fl & 2) && s.mLinearVelocity.IsNearZero()) ? EActivation::DontActivate : EActivation::Activate);
	return b->GetID().GetIndexAndSequenceNumber();
}
API void g_adopt(uint32 id, int surface) { if (Body *b = bodyOf(id)) { const float im = b->IsDynamic() ? b->GetMotionPropertiesUnchecked()->GetInverseMassUnchecked() : 0; initExt(*b, im > 0 ? 1 / im : 75.0f, surface); X(*b).fric = b->GetFriction(); X(*b).rest = b->GetRestitution(); snap(*b); } }
static bool touching(const Body &b, const Body &st, const Shape *s)
{
	if (!s) return false; CollideShapeSettings cs; cs.mMaxSeparationDistance = 0.04f; cs.mBackFaceMode = EBackFaceMode::CollideWithBackFaces; AnyHitCollisionCollector<CollideShapeCollector> c;
	CollisionDispatch::sCollideShapeVsShape(b.GetShape(), s, Vec3::sOne(), Vec3::sOne(), Mat44(b.GetCenterOfMassTransform()), Mat44::sRotationTranslation(st.GetRotation(), Vec3(st.GetPosition())).PreTranslated(s->GetCenterOfMass()), SubShapeIDCreator(), SubShapeIDCreator(), cs, c); return c.HadHit();
}
/// wakes exactly the sleepers that lean or lie on `st` now and would not any more with the shape `after` (null = it goes away)
static void wakeLost(const Body &st, const Shape *after)
{
	if (!st.IsInBroadPhase() || (layerOf(st) & (L_CHARACTER | L_SENSOR | L_FOLIAGE | L_DEBRIS))) return; AABox box = st.GetWorldSpaceBounds(); box.ExpandBy(Vec3::sReplicate(0.05f)); constexpr uint32 WHO = L_DYNAMIC | L_DEBRIS | L_VEHICLE | L_RAGDOLL;
	static AllHitCollisionCollector<CollideShapeBodyCollector> col; col.Reset(); gSys->GetBroadPhaseQuery().CollideAABox(box, col, BroadF(WHO), LayerF(WHO)); uint tested = 0;
	for (const BodyID &id : col.mHits) { const Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b || b == &st || !b->IsDynamic() || b->IsActive()) continue; if (++tested > 400 || (touching(*b, st, st.GetShape()) && !touching(*b, st, after))) gBI->ActivateBody(id); }
}
/// replace the shape; adds the body to the world when it was waiting for its cooked mesh
API int g_set_shape(uint32 id, const Shape *s, int mass) { Body *b = bodyOf(id); if (!b || !s || (!b->IsStatic() && b->IsDynamic() && s->MustBeStatic())) return 0; if (b->IsStatic()) wakeLost(*b, s); gBI->SetShape(b->GetID(), s, mass != 0, EActivation::DontActivate); if (mass) soundInertia(*b); if (!b->IsInBroadPhase()) { gBI->AddBody(b->GetID(), EActivation::DontActivate); pauseJoints(id); } snap(*b); return 1; }
API void g_remove(uint32 id)
{
	Body *b = bodyOf(id); if (!b) return; Ext &x = X(*b); if (x.joints) for (uint k = 0; k < gJ.size(); ++k) if (gJ[k].c && (gJ[k].a == id || gJ[k].b == id)) { if (gBrokenN < 256) { gBrokenJ[gBrokenN] = jointId(k); gBrokenL[gBrokenN++] = -1; } freeJoint(k); }
	// things that were resting on it must notice (removed walls, floors, tables)
	if (b->IsInBroadPhase()) { if (b->GetWorldSpaceBounds().GetSize().ReduceMax() < 30.0f) wakeLost(*b, nullptr); /* a ground tile that streams out must not wake what sleeps on it */ gBI->RemoveBody(b->GetID()); }
	x = Ext(); gBI->DestroyBody(BodyID(id));
}
API void g_enable(uint32 id, int on) { Body *b = bodyOf(id); if (!b) return; if (on && !b->IsInBroadPhase()) gBI->AddBody(b->GetID(), EActivation::Activate); else if (!on && b->IsInBroadPhase()) { wakeLost(*b, nullptr); gBI->RemoveBody(b->GetID()); } pauseJoints(id); }
API int g_alive(uint32 id) { return bodyOf(id) != nullptr; }
API Body *g_body(uint32 id) { return bodyOf(id); }
/// bit 0 awake, 1-2 motion type (0 static 1 kinematic 2 dynamic), 3 in the world, 4 sensor
API uint g_state(uint32 id) { const Body *b = bodyOf(id); return b ? uint(b->IsActive()) | (uint(b->GetMotionType()) << 1) | (uint(b->IsInBroadPhase()) << 3) | (uint(b->IsSensor()) << 4) : 0; }
API void g_pose_set(uint32 id, float x, float y, float z, float qx, float qy, float qz, float qw, int wake) { Body *b = bodyOf(id); if (!b) return; const float q[4] = { qx, qy, qz, qw }; gBI->SetPositionAndRotation(b->GetID(), RVec3(x, y, z), Q(q), wake && b->IsInBroadPhase() ? EActivation::Activate : EActivation::DontActivate); snap(*b); }
/// moves a kinematic body to a place; it stops there when nobody drives it on (Jolt alone would let it glide on for ever). tRail = last tick of the drive
static void drive(Body &b, RVec3Arg p, QuatArg q, float dt) { gBI->MoveKinematic(b.GetID(), p, q, dt); X(b).tRail = gTick + max(1u, uint32(dt * 60.0f + 0.5f)); }
API void g_kinematic(uint32 id, float x, float y, float z, float qx, float qy, float qz, float qw, float dt) { Body *b = bodyOf(id); if (!b || b->IsStatic()) return; dt = fin(dt, gDt, 1e-3f, 10); const float q[4] = { qx, qy, qz, qw }; if (b->IsKinematic()) { drive(*b, RVec3(x, y, z), Q(q), dt); return; }
	X(*b).tRail = gTick; // dynamic body on rails: reach the pose by velocity so that a collision still exchanges momentum with its real mass
	const Quat r = Q(q); const Vec3 to = Vec3(x, y, z) + r * b->GetShape()->GetCenterOfMass(), d = to - Vec3(b->GetCenterOfMassPosition()); Quat dq = r * b->GetRotation().Conjugated(); Vec3 ax; float an; dq.EnsureWPositive().GetAxisAngle(ax, an); gBI->SetLinearAndAngularVelocity(b->GetID(), d / dt, ax * (an / dt)); }
API void g_vel_set(uint32 id, float x, float y, float z, int w, float wx, float wy, float wz) { Body *b = bodyOf(id); if (!b || b->IsStatic()) return; if (b->IsKinematic()) X(*b).tRail = 0; if (w) gBI->SetLinearAndAngularVelocity(b->GetID(), Vec3(x, y, z), Vec3(wx, wy, wz)); else gBI->SetLinearVelocity(b->GetID(), Vec3(x, y, z)); }
static void autoCcd(Body &b) { Ext &x = X(b); if (b.GetMotionPropertiesUnchecked()->GetMotionQuality() == EMotionQuality::Discrete && b.GetLinearVelocity().Length() * gDt > 0.8f * max(0.01f, x.size)) { gBI->SetMotionQuality(b.GetID(), EMotionQuality::LinearCast); x.flags |= X_AUTOCCD; } }
API void g_impulse(uint32 id, float x, float y, float z, int at, float px, float py, float pz) { Body *b = bodyOf(id); if (!b || !b->IsDynamic() || !b->IsInBroadPhase()) return; if (at) gBI->AddImpulse(b->GetID(), Vec3(x, y, z), RVec3(px, py, pz)); else gBI->AddImpulse(b->GetID(), Vec3(x, y, z)); if (X(*b).size < 0.25f) autoCcd(*b); }
API void g_twist(uint32 id, float x, float y, float z) { Body *b = bodyOf(id); if (b && b->IsDynamic() && b->IsInBroadPhase()) gBI->AddAngularImpulse(b->GetID(), Vec3(x, y, z)); }
API void g_force(uint32 id, float x, float y, float z, int at, float px, float py, float pz) { Body *b = bodyOf(id); if (!b || !b->IsDynamic() || !b->IsInBroadPhase()) return; if (at) gBI->AddForce(b->GetID(), Vec3(x, y, z), RVec3(px, py, pz)); else gBI->AddForce(b->GetID(), Vec3(x, y, z)); }
API void g_torque(uint32 id, float x, float y, float z) { Body *b = bodyOf(id); if (b && b->IsDynamic() && b->IsInBroadPhase()) gBI->AddTorque(b->GetID(), Vec3(x, y, z)); }
API void g_wake(uint32 id) { Body *b = bodyOf(id); if (b && !b->IsStatic() && b->IsInBroadPhase()) gBI->ActivateBody(b->GetID()); }
API void g_sleep(uint32 id) { Body *b = bodyOf(id); if (b && !b->IsStatic() && b->IsInBroadPhase()) gBI->DeactivateBody(b->GetID()); }
API int g_motion(uint32 id, int m) { Body *b = bodyOf(id); if (!b || !b->GetMotionPropertiesUnchecked()) return 0; const EMotionType t = m == 0 ? EMotionType::Static : m == 1 ? EMotionType::Kinematic : EMotionType::Dynamic; if (b->GetMotionType() == t) return 1; gBI->SetMotionType(b->GetID(), t, m == 0 || !b->IsInBroadPhase() ? EActivation::DontActivate : EActivation::Activate); if (m != 0) { MotionProperties *mp = b->GetMotionPropertiesUnchecked(); if (m == 2 && mp->GetInverseMassUnchecked() <= 0) mp->SetInverseMass(1 / max(0.01f, X(*b).mass)); } if (!b->IsInBroadPhase()) pauseJoints(id); snap(*b); return 1; }
API void g_layer(uint32 id, uint32 l) { if (Body *b = bodyOf(id)) gBI->SetObjectLayer(b->GetID(), l); }
API void g_sensor(uint32 id, int on) { if (Body *b = bodyOf(id)) b->SetIsSensor(on != 0); }
/// key: 0 friction, 1 restitution, 2 break impulse, 3 aero factor, 4 buoyancy, 5 gravity, 6 lin damping, 7 ang damping, 8 surface, 9 mass, 10 max lin speed, 11 max ang speed, 12 silent, 13 ask, 14 ccd, 15 allow sleep, 16 sheltered from wind, 17 inertia factor (once)
API void g_set(uint32 id, int key, float v)
{
	Body *b = bodyOf(id); if (!b || !(fabsf(v) < 1e30f)) return; Ext &x = X(*b); MotionProperties *mp = b->GetMotionPropertiesUnchecked(); const auto flag = [&](uint8 f) { if (v != 0) x.flags |= f; else x.flags &= uint8(~f); };
	switch (key)
	{
	case 0: x.fric = min(v, 100.0f); break; case 1: x.rest = min(v, 1.0f); break; case 2: x.brk = v; x.flags &= uint8(~X_BROKEN); break; case 3: x.air = Clamp(v, 0.0f, 1000.0f); break; case 4: x.buoy = Clamp(v, 0.0f, 100.0f); break; case 5: if (mp) mp->SetGravityFactor(Clamp(v, -100.0f, 100.0f)); break; case 6: if (mp) mp->SetLinearDamping(Clamp(v, 0.0f, 60.0f)); break; case 7: if (mp) mp->SetAngularDamping(Clamp(v, 0.0f, 60.0f)); break; case 8: x.surface = uint8(v); break;
	case 9: if (mp && v > 0) { v = Clamp(v, 1e-5f, 1e8f); const float k = x.mass > 0 ? x.mass / v : 1; mp->SetInverseMass(1 / v); mp->SetInverseInertia(mp->GetInverseInertiaDiagonal() * k, mp->GetInertiaRotation()); x.mass = v; } break;
	case 10: if (mp) mp->SetMaxLinearVelocity(Clamp(v, 0.0f, 2000.0f)); break; case 11: if (mp) mp->SetMaxAngularVelocity(Clamp(v, 0.0f, 500.0f)); break; case 12: flag(X_SILENT); break; case 13: flag(X_ASK); break; case 14: if (mp) gBI->SetMotionQuality(b->GetID(), v != 0 ? EMotionQuality::LinearCast : EMotionQuality::Discrete); break; case 15: if (mp) b->SetAllowSleeping(v != 0); break; case 16: flag(X_SHELTER); break; case 17: if (mp && v > 0) mp->SetInverseInertia(mp->GetInverseInertiaDiagonal() / Clamp(v, 0.01f, 1000.0f), mp->GetInertiaRotation()); break; // times more sluggish in rotation (keeps chains of light parts calm)
	}
}
API void g_conveyor(uint32 id, float x, float y, float z) { if (Body *b = bodyOf(id)) { float *c = X(*b).conv; c[0] = fin(x, 0, -60, 60); c[1] = fin(y, 0, -60, 60); c[2] = fin(z, 0, -60, 60); } }
API void g_bounds(uint32 id) { if (const Body *b = bodyOf(id)) { put(gIO, b->GetWorldSpaceBounds().mMin); put(gIO + 3, b->GetWorldSpaceBounds().mMax); } }
API float g_kinetic() { double e = 0; const BodyID *act = gSys->GetActiveBodiesUnsafe(EBodyType::RigidBody); const uint n = gSys->GetNumActiveBodies(EBodyType::RigidBody); for (uint k = 0; k < n; ++k) { const Body *b = bodyOf(act[k].GetIndexAndSequenceNumber()); if (!b || !b->IsDynamic()) continue; const MotionProperties *mp = b->GetMotionPropertiesUnchecked(); const float m = 1 / mp->GetInverseMassUnchecked(); e += 0.5 * m * mp->GetLinearVelocity().LengthSq() - 9.81 * 0; const Vec3 w = b->GetRotation().Conjugated() * mp->GetAngularVelocity(), wl = mp->GetInertiaRotation().Conjugated() * w, id = mp->GetInverseInertiaDiagonal(); for (int c = 0; c < 3; ++c) if (id[c] > 0) e += 0.5 * wl[c] * wl[c] / id[c]; } return float(e); }

// ------------------------------------------------------------------ air, wind fields, water
struct Field { int kind; Vec3 p, d; float r, s; uint32 until; uint32 key; };
static Field gField[32]; static uint gFieldN = 0; static uint32 gFieldKey = 1;
/// kind 0 stream along d, 1 radial outwards (negative s = suction), 2 vortex around d, 3 rotor downwash; s in m/s at the centre
API uint32 g_field(int kind, float x, float y, float z, float dx, float dy, float dz, float r, float s, float seconds) { if (gFieldN >= 32 || !good(Vec3(x, y, z), Vec3::sZero())) return 0; gField[gFieldN++] = { kind, Vec3(x, y, z), unit(dx, dy, dz), fin(r, 0.1f, 0.1f, 5000), fin(s, 0, -200, 200), seconds > 0 ? gTick + ticks(seconds) + 1 : 0xffffffffu, gFieldKey }; return gFieldKey++; }
API void g_field_move(uint32 key, float x, float y, float z, float dx, float dy, float dz, float r, float s) { if (good(Vec3(x, y, z), Vec3::sZero())) for (uint i = 0; i < gFieldN; ++i) if (gField[i].key == key) { gField[i].p = Vec3(x, y, z); gField[i].d = unit(dx, dy, dz); gField[i].r = fin(r, 0.1f, 0.1f, 5000); gField[i].s = fin(s, 0, -200, 200); } }
API void g_field_free(uint32 key) { for (uint i = 0; i < gFieldN; ++i) if (gField[i].key == key) { gField[i] = gField[--gFieldN]; return; } }
static Vec3 fieldAt(Vec3Arg p)
{
	Vec3 w = Vec3::sZero(); for (uint i = 0; i < gFieldN; ++i)
	{
		const Field &f = gField[i]; const Vec3 d = p - f.p; const float l2 = d.LengthSq(); if (!(l2 < f.r * f.r)) continue; const float l = sqrtf(l2), kk = f.s * (1 - l / f.r);
		switch (f.kind)
		{
		case 0: w += f.d * kk; break; case 1: w += d * (kk / max(l, 0.2f)); break; case 2: w += f.d.Cross(d) * (kk / max(l, 0.2f)) - (d - f.d * d.Dot(f.d)) * (0.35f * kk / max(l, 0.2f)) + f.d * (0.25f * kk); break;
		case 3: { const float down = -d.Dot(Vec3::sAxisY()); if (down < 0) break; const Vec3 h(d.GetX(), 0, d.GetZ()); const float hl = h.Length(), q = down / f.r; w += Vec3(0, -f.s * max(0.0f, 1 - hl / (0.5f * f.r)) * (1 - q), 0) + h * (f.s * 0.8f * q * (1 - hl / f.r) / max(hl, 0.3f)); break; }
		}
	}
	return w;
}
API void g_wind(float x, float y, float z) { gWind = Vec3(fin(x, 0, -100, 100), fin(y, 0, -100, 100), fin(z, 0, -100, 100)); }
struct AnyF final : CastRayCollector { bool hit = false; void AddHit(const RayCastResult &) override { hit = true; ForceEarlyOut(); } };
static bool rayBlocked(Vec3Arg from, Vec3Arg d, uint32 mask) { AnyF c; RayCastSettings s; s.SetBackFaceMode(EBackFaceMode::CollideWithBackFaces); gNQ->CastRay(RRayCast(RVec3(from), d), s, c, BroadF(mask), LayerF(mask)); return c.hit; }
static void air(float dt)
{
	for (uint i = 0; i < gFieldN;) if (gField[i].until <= gTick) gField[i] = gField[--gFieldN]; else ++i;
	// gusts and blasts pick up light things that are asleep
	if (gFieldN && gTick % 12 == 0) for (uint i = 0; i < gFieldN; ++i)
	{
		const Field &f = gField[i]; AllHitCollisionCollector<CollideShapeBodyCollector> c; gSys->GetBroadPhaseQuery().CollideSphere(f.p, f.r, c, BroadF(L_DYNAMIC | L_DEBRIS), LayerF(L_DYNAMIC | L_DEBRIS));
		for (const BodyID &id : c.mHits) { Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b || b->IsActive() || !b->IsDynamic()) continue; const float w = fieldAt(Vec3(b->GetCenterOfMassPosition())).Length(); if (X(*b).air * w * w > 4.0f) gBI->ActivateBody(id); }
	}
	const BodyID *act = gSys->GetActiveBodiesUnsafe(EBodyType::RigidBody); const uint n = gSys->GetNumActiveBodies(EBodyType::RigidBody); const bool wind = gWind.LengthSq() > 0.25f;
	for (uint k = 0; k < n; ++k)
	{
		Body *b = bodyOf(act[k].GetIndexAndSequenceNumber()); if (!b || !b->IsDynamic()) continue; Ext &x = X(*b); if (x.air <= 0) continue; MotionProperties *mp = b->GetMotionPropertiesUnchecked(); const Vec3 v = mp->GetLinearVelocity(); Vec3 w = Vec3::sZero(); const Vec3 p(b->GetCenterOfMassPosition());
		if (x.air > 0.02f)
		{
			if (wind && x.air > 0.06f) { if (gTick - x.tAir > 45) { x.tAir = gTick - (gRng & 7); if (rayBlocked(p, Vec3(0, 40, 0), L_WORLD | L_GLASS)) x.flags |= X_SHELTER; else x.flags &= uint8(~X_SHELTER); } if (!(x.flags & X_SHELTER)) w += gWind; }
			if (gFieldN) w += fieldAt(p);
		}
		const Vec3 rel = w - v; const float s2 = rel.LengthSq(); if (s2 < 0.04f) continue; const float s = sqrtf(s2), q = x.air * s * dt; mp->SetLinearVelocityClamped(v + rel * (q / (1 + q)));
		if (x.air > 0.8f) { const float a = min(14.0f, x.air * s) * dt * 6; mp->SetAngularVelocityClamped(mp->GetAngularVelocity() * (1 / (1 + 2.5f * dt)) + Vec3(rnd() - 0.5f, rnd() - 0.5f, rnd() - 0.5f) * a); }
	}
}
/// active bodies that may touch water: io = [id, x, half width, z, lowest point, velocity along x, z, -] each; JS answers with [id, level (-1e9 = none), slope along x, slope along z, velocity of the water x y z, -] and calls g_buoy
API uint g_wet(float yMax)
{
	const BodyID *act = gSys->GetActiveBodiesUnsafe(EBodyType::RigidBody); const uint n = gSys->GetNumActiveBodies(EBodyType::RigidBody); uint c = 0;
	for (uint k = 0; k < n && c < 4096; ++k)
	{
		const Body *b = bodyOf(act[k].GetIndexAndSequenceNumber()); if (!b || !b->IsDynamic() || X(*b).buoy <= 0) continue; const float y = b->GetWorldSpaceBounds().mMin.GetY(); const Vec3 v = b->GetLinearVelocity(); if (y > yMax && !(X(*b).flags & X_WET) && ((k + gTick) & (v.GetY() < -1 ? 1 : 7))) continue; // pools on terraces and roofs: looked for now and then
		const Vec3 p(b->GetCenterOfMassPosition()), e = b->GetWorldSpaceBounds().GetSize(); float *o = gIO + c * 8; U(0)[c++ * 8] = act[k].GetIndexAndSequenceNumber(); o[1] = p.GetX(); o[2] = max(e.GetX(), e.GetZ()) * 0.5f; o[3] = p.GetZ(); o[4] = y; o[5] = v.GetX(); o[6] = v.GetZ(); o[7] = 0;
	}
	return c;
}
/// sleeping loose bodies in a box (things left on the beach until the next wave takes them): io = [id, x, lowest point, z] each
API uint g_ashore(float x, float z, float r, float y0, float y1)
{
	AllHitCollisionCollector<CollideShapeBodyCollector> h; gSys->GetBroadPhaseQuery().CollideAABox(AABox(Vec3(x - r, y0, z - r), Vec3(x + r, y1, z + r)), h, BroadF(L_DYNAMIC | L_DEBRIS | L_RAGDOLL), LayerF(L_DYNAMIC | L_DEBRIS | L_RAGDOLL)); uint c = 0;
	for (const BodyID &id : h.mHits) { const Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b || b->IsActive() || !b->IsDynamic() || X(*b).buoy <= 0 || c >= 4096) continue; const Vec3 p(b->GetCenterOfMassPosition()); float *o = gIO + c * 4; U(0)[c++ * 4] = id.GetIndexAndSequenceNumber(); o[1] = p.GetX(); o[2] = b->GetWorldSpaceBounds().mMin.GetY(); o[3] = p.GetZ(); }
	return c;
}
static void afloat(Body &b, Ext &x, float lv, float sx, float sz, Vec3 flow, float dt)
{
	MotionProperties *mp = b.GetMotionPropertiesUnchecked(); const Vec3 p(b.GetCenterOfMassPosition()); Soak o; soak(b.GetShape(), Mat44::sRotation(b.GetRotation()), Vec3::sOne(), Plane::sFromPointAndNormal(Vec3(0, lv - p.GetY(), 0), Vec3(-sx, 1, -sz).Normalized()), o); if (!(o.sv > 0) || !(o.tv > 0)) return;
	const float f = min(1.0f, o.sv / o.tv), im = mp->GetInverseMass(); float g = 9.81f * mp->GetGravityFactor(), buoy = x.buoy; Vec3 r = o.c / o.sv; const Vec3 e = b.GetWorldSpaceBounds().GetSize(), l = b.GetShape()->GetLocalBounds().GetSize(); const Mat44 I = b.GetInverseInertia(); Vec3 v = mp->GetLinearVelocity(), w = mp->GetAngularVelocity(); if (!(im > 0)) return;
	// cars come with their own gravity (factor 0). The air in the cabin carries one for some seconds, it floods from the bonnet backwards and goes down nose first; two-wheelers sink at once
	if (g == 0 && layerOf(b) == L_VEHICLE && x.tRail + 2 < gTick) { g = 9.81f; const float in = (f - 0.15f) * 5; x.flood = Clamp(x.flood + dt * (in > 0 ? (0.5f + f) / 12 * min(in, 1.0f) : in / 10), 0.0f, 1.0f); /* from the door sills on; in a ford it runs out again */ buoy = min(buoy, x.mass < 450 ? 0.4f : 2.4f - 1.85f * x.flood); r -= b.GetRotation().RotateAxisZ() * (l.GetZ() * 0.05f * x.flood); }
	// lift along the normal of the surface, so a swell carries things down its slope. The stiffness of the water line goes in implicitly (s): a bottle or a sheet of paper cannot jump about, and a heaving raft calms down as it does by the waves it makes
	const float s = f < 0.999f ? buoy * g * dt * dt * 0.8f * e.GetX() * e.GetZ() / o.tv : 0, up = buoy * f * g * dt, rate = x.flags & X_WET ? Clamp((lv - x.level) / dt, -4.0f, 4.0f) : 0; const Vec3 lift(-sx * up, up, -sz * up);
	Vec3 dw = I.Multiply3x3(r.Cross(lift / im)); dw = Vec3((dw.GetX() - s * w.GetX()) / (1 + s), dw.GetY(), (dw.GetZ() - s * w.GetZ()) / (1 + s)); v += Vec3(lift.GetX(), (up - g * dt - s * (v.GetY() - rate)) / (1 + s) + g * dt, lift.GetZ()); w += dw;
	// drag against the moving water: a share of the difference, so it can never overshoot. Waves are felt less in the deep
	flow *= expf(-0.25f * max(0.0f, lv - p.GetY())); const Vec3 rel = flow - v - w.Cross(r); const float sp = rel.Length(); if (sp > 1e-4f)
	{
		const Vec3 d = (b.GetRotation().Conjugated() * rel).Abs() / sp; const float A = d.GetX() * l.GetY() * l.GetZ() + d.GetY() * l.GetZ() * l.GetX() + d.GetZ() * l.GetX() * l.GetY(), q = 0.35f * f * A * sp * dt * x.buoy / o.tv; const Vec3 dv = rel * (q / (1 + q)); v += dv;
		Vec3 t = I.Multiply3x3(r.Cross(dv / im)); const float lim = sp / max(0.02f, r.Length()), tl = t.Length(); if (tl > lim) t *= lim / tl; w += t;
	}
	w *= 1 / (1 + f * dt * (1.5f + 0.5f * w.Length())); mp->SetLinearVelocityClamped(v); mp->SetAngularVelocityClamped(w);
}
/// in: see g_wet; fx, fz = current everywhere. returns the number of bodies that just fell in; io = [id, x, level, z, speed, mass] each
API uint g_buoy(uint n, float dt, float fx, float fz)
{
	constexpr uint OUT = 1 << 16; fx = fin(fx, 0, -20, 20); fz = fin(fz, 0, -20, 20); uint out = 0; for (uint i = 0; i < n; ++i)
	{
		const float *a = gIO + i * 8; const uint32 id = U(0)[i * 8]; const float lv = a[1]; Body *b = bodyOf(id); if (!b) continue; Ext &x = X(*b); if (!(lv > -1e8f && lv < 1e6f) || b->GetWorldSpaceBounds().mMin.GetY() > lv) { if (x.flags & X_WET) { x.flags &= uint8(~X_WET); x.tDry = gTick; } continue; }
		if (x.flood > 0 && !(x.flags & X_WET)) x.flood = max(0.0f, x.flood - float(gTick - x.tDry) * gDt / 10); // what ran out of it on dry land
		const Vec3 p(b->GetCenterOfMassPosition()), v = b->GetLinearVelocity(), c(fx + fin(a[4], 0, -20, 20), fin(a[5], 0, -20, 20), fz + fin(a[6], 0, -20, 20)); afloat(*b, x, lv, fin(a[2], 0, -0.7f, 0.7f), fin(a[3], 0, -0.7f, 0.7f), c, dt);
		// waves and currents keep it moving, and nobody falls asleep while still bobbing: calm = slower than 4 mm/s and half a degree per second over the last step
		const float *q0 = gPrev + b->GetID().GetIndex() * 8, *q1 = q0 - gPrev + gCur; float mv = 0, tn = 0, sg = 0; for (int k = 0; k < 3; ++k) mv += (q1[k] - q0[k]) * (q1[k] - q0[k]); for (int k = 4; k < 8; ++k) sg += q1[k] * q0[k]; for (int k = 4; k < 8; ++k) { const float e = q1[k] - (sg < 0 ? -q0[k] : q0[k]); tn += e * e; }
		if (fabsf(lv - x.level) > 0.0008f || c.LengthSq() > 0.0025f || mv > 1.6e-5f * dt * dt || tn > 1.9e-5f * dt * dt) b->ResetSleepTimer(); x.level = lv;
		if (!(x.flags & X_WET)) { x.flags |= X_WET; const float sp = -v.GetY(); if (sp > 0.8f && out < 64) { float *o = gIO + OUT + out * 6; U(OUT)[out * 6] = id; o[1] = p.GetX(); o[2] = lv; o[3] = p.GetZ(); o[4] = v.Length(); o[5] = x.mass; ++out; } }
	}
	memcpy(gIO, gIO + OUT, out * 24); return out;
}

// ------------------------------------------------------------------ step
API void g_init(PhysicsSystem *s)
{
	gSys = s; gBI = &s->GetBodyInterfaceNoLock(); gNQ = &s->GetNarrowPhaseQueryNoLock(); gTemp = new TempAllocatorImplWithMallocFallback(24 * 1024 * 1024); gJobs = new JobSystemSingleThreaded(cMaxPhysicsJobs); s->SetContactListener(&gListener); s->SetCombineFriction(combineFriction); s->SetCombineRestitution(combineRestitution); s->AddStepListener(&gSub);
	for (uint i = 0; i < NSURF; ++i) { gDens[i] = 700; gFric[i] = 0.6f; gRest[i] = 0.1f; }
}
API float *g_io() { return gIO; }
API float *g_poses(int prev) { return prev ? gPrev : gCur; }
API uint32 *g_active() { return gAct; }
API float *g_tables(int i) { return i == 0 ? gDens : i == 1 ? gFric : gRest; }
API void g_events_cfg(float minImp, int ask, float askImp) { gMinImp = minImp; gAsk = ask != 0; gAskImp = askImp; }
static float gTune[8] = { 0.005f, 0.2f, 2, 0.02f, 1e-4f, 0.8f, 0, 1.5f }; static bool gTuned = true;
API void g_tune(uint i, float v) { if (i < 8) { gTune[i] = v; gTuned = true; } }
/// one simulation step. returns the number of awake bodies; g_active() lists them followed by those that fell asleep (count in io[0]); io[1] events, io[2] scrapes, io[3] broken joints, io[4] error bits, io[5] awake dynamic vehicles that are not on rails, io[6] bodies whose pose was not a number (put back)
/// steps: collision sub steps while fewer than `calm` bodies are awake, or fewer than `busy` with a simulated vehicle among them; else one
API uint g_step(float dt, int steps, uint calm, uint busy)
{
	// tall stacks (crates, pallets, bricks) stand only with two sub steps: with one the weight does not get down to the lowest contact within the passes and the tower sways or topples. A collapse gets one step and fewer passes.
	// slop 5 mm: a phone or a can must not sink into the table. Jolt counts the time at rest once per update, with the length of one sub step
	static uint veh = 0; const uint awake = gSys->GetNumActiveBodies(EBodyType::RigidBody); const int sub = awake < calm || (veh && awake < busy) ? steps : 1;
	{ const uint v = awake < calm ? 16 : awake < 480 ? 13 : 10; const float rest = 0.5f / float(sub); PhysicsSettings s = gSys->GetPhysicsSettings(); if (s.mNumVelocitySteps != v || s.mPenetrationSlop != gTune[0] || s.mTimeBeforeSleep != rest || gTuned) { gTuned = false; s.mNumVelocitySteps = v; s.mPenetrationSlop = gTune[0]; s.mTimeBeforeSleep = rest; s.mBaumgarte = gTune[1]; s.mNumPositionSteps = uint(gTune[2]); s.mSpeculativeContactDistance = gTune[3]; s.mContactPointPreserveLambdaMaxDistSq = gTune[4]; s.mMinVelocityForRestitution = gTune[5]; s.mUseBodyPairContactCache = gTune[6] < 0.5f; gSys->SetPhysicsSettings(s); } }
	gDt = dt / float(sub); ++gTick; for (uint i = 0; i < gGhostN;) if (gGhost[i].until <= gTick) gGhost[i] = gGhost[--gGhostN]; else ++i;
	// events that waited for their impulse stay at the front, everything already delivered is dropped
	{ uint o = 0; for (uint i = 0; i < gEvN; ++i) if (gEv[i].lam < 0) { if (o != i) gEv[o] = gEv[i]; ++o; } gEvN = o; gEvOut = 0; } gScrN = 0;
	for (Joint &j : gJ) if (j.c && j.type != J_SWING) { j.live = j.c->IsActive(); if (j.live) j.load = j.turn = 0; }
	for (uint k = 0; k < gActN; ++k) { Ext &x = gX[gAct[k] & BodyID::cMaxBodyIndex]; if (!x.tRail || x.tRail >= gTick) continue; const Body *b = bodyOf(gAct[k]); if (b && b->IsKinematic()) { x.tRail = 0; gBI->SetLinearAndAngularVelocity(b->GetID(), Vec3::sZero(), Vec3::sZero()); } }
	applyKicks(); air(dt); const EPhysicsUpdateError err = gSys->Update(dt, sub, gTemp, gJobs); settleEvents(); breakJoints();
	std::memcpy(gWas, gAct, gActN * 4); gWasN = gActN; const BodyID *act = gSys->GetActiveBodiesUnsafe(EBodyType::RigidBody); const uint n = gSys->GetNumActiveBodies(EBodyType::RigidBody); gActN = 0; uint sick = 0; veh = 0;
	for (uint k = 0; k < n; ++k)
	{
		const uint32 id = act[k].GetIndexAndSequenceNumber(); const uint i = act[k].GetIndex(); Body *b = bodyOf(id); if (!b) continue; gStamp[i] = gTick; gAct[gActN++] = id; if (layerOf(*b) == L_VEHICLE && b->IsDynamic() && gX[i].tRail + 2 < gTick) ++veh; if (!(b->GetCenterOfMassPosition().LengthSq() < 1e13f) || !(b->GetLinearVelocity().LengthSq() + b->GetAngularVelocity().LengthSq() < 1e10f)) { const float *c = gCur + i * 8; ++sick; gBI->SetPositionRotationAndVelocity(b->GetID(), RVec3(V(c)), Q(c + 4), Vec3::sZero(), Vec3::sZero()); } /* NaN or thrown out of the universe: back to the last good place, at rest */ memcpy(gPrev + i * 8, gCur + i * 8, 32); readPose(*b, gCur + i * 8);
		Ext &x = gX[i]; if (!x.joints && !(x.flags & X_WET) && b->IsDynamic() && layerOf(*b) != L_VEHICLE) { const float v = b->GetLinearVelocity().LengthSq() * 11 + b->GetAngularVelocity().LengthSq() * 2; if (v < 1) { const float f = 1 - gTune[7] * dt * (1 - v); MotionProperties *m = b->GetMotionPropertiesUnchecked(); m->SetLinearVelocity(m->GetLinearVelocity() * f); m->SetAngularVelocity(m->GetAngularVelocity() * f); } }
		if ((x.flags & X_AUTOCCD) && b->IsDynamic() && b->GetLinearVelocity().Length() * gDt < 0.3f * max(0.01f, x.size)) { x.flags &= uint8(~X_AUTOCCD); gBI->SetMotionQuality(b->GetID(), EMotionQuality::Discrete); }
	}
	gSleptN = 0; for (uint k = 0; k < gWasN; ++k) { const uint i = gWas[k] & BodyID::cMaxBodyIndex; if (gStamp[i] == gTick) continue; const Body *b = bodyOf(gWas[k]); if (!b) continue; snap(*b); if (gActN + gSleptN < MAXB) gAct[gActN + gSleptN++] = gWas[k]; }
	U(0)[0] = gSleptN; U(0)[1] = gEvN; U(0)[2] = gScrN; U(0)[3] = gBrokenN; U(0)[4] = uint32(err); U(0)[5] = veh; U(0)[6] = sick; return gActN;
}
/// events of the last step, strongest first, merged per body pair and place: 20 words each
API uint g_events(float *o, uint cap)
{
	static uint16 ord[MAXEV]; uint n = 0; for (uint i = 0; i < gEvN; ++i) if (gEv[i].lam >= 0) ord[n++] = uint16(i); uint out = 0; std::sort(ord, ord + n, [](uint16 a, uint16 b) { return gEv[a].lam > gEv[b].lam; });
	for (uint k = 0; k < n && out < cap; ++k)
	{
		const Ev &e = gEv[ord[k]]; bool merged = false; const uint from = out > 24 ? out - 24 : 0; for (uint q = from; q < out && !merged; ++q) { float *w = o + q * 20; uint32 *u = reinterpret_cast<uint32 *>(w); if (u[0] == e.a && u[1] == e.b && (V(w + 5) - e.p).LengthSq() < 0.09f && V(w + 8).Dot(e.n) > 0.94f) { if (!(e.flags & (E_SENSOR | E_CCD))) w[11] += e.lam; w[12] = max(w[12], e.vn); u[15] |= e.flags; merged = true; } }
		if (merged) continue; const Body *a = bodyOf(e.a), *b = bodyOf(e.b); if (!a || !b) continue; float *w = o + out++ * 20; uint32 *u = reinterpret_cast<uint32 *>(w); uint32 sa, ta, sb, tb; resolve(*a, e.sa, sa, ta); resolve(*b, e.sb, sb, tb);
		u[0] = e.a; u[1] = e.b; u[2] = ta; u[3] = tb; u[4] = sa | (sb << 8); put(w + 5, e.p); put(w + 8, e.n); w[11] = e.lam; w[12] = e.vn; w[13] = e.vt; w[14] = X(*a).mass; u[15] = e.flags; w[16] = X(*b).mass; w[17] = e.est; u[18] = layerOf(*a) | (layerOf(*b) << 16);
	}
	return out;
}
/// one event being asked about (js_ask)
API void g_event_peek(uint i, float *w) { const Ev &e = gEv[i]; uint32 *u = reinterpret_cast<uint32 *>(w); uint32 sa = 0, ta = 0, sb = 0, tb = 0; const Body *a = bodyOf(e.a), *b = bodyOf(e.b); if (a) resolve(*a, e.sa, sa, ta); if (b) resolve(*b, e.sb, sb, tb); u[0] = e.a; u[1] = e.b; u[2] = ta; u[3] = tb; u[4] = sa | (sb << 8); put(w + 5, e.p); put(w + 8, e.n); w[11] = e.est; w[12] = e.vn; w[13] = e.vt; w[14] = a ? X(*a).mass : 0; u[15] = e.flags; w[16] = b ? X(*b).mass : 0; w[17] = e.est; }
API uint g_scrapes(float *o) { for (uint i = 0; i < gScrN; ++i) { const Scr &s = gScr[i]; float *w = o + i * 16; uint32 *u = reinterpret_cast<uint32 *>(w); uint32 sa = 0, sb = 0, t; const Body *a = bodyOf(s.a), *b = bodyOf(s.b); if (a) resolve(*a, s.sa, sa, t); if (b) resolve(*b, s.sb, sb, t); u[0] = s.a; u[1] = s.b; u[2] = sa | (sb << 8); put(w + 3, s.p); put(w + 6, s.n); put(w + 9, s.v); w[12] = s.lam / gDt; } return gScrN; }
API uint g_broken(float *o) { for (uint i = 0; i < gBrokenN; ++i) { reinterpret_cast<uint32 *>(o)[i * 2] = gBrokenJ[i]; o[i * 2 + 1] = gBrokenL[i]; } const uint n = gBrokenN; gBrokenN = 0; return n; }

// ------------------------------------------------------------------ queries
/// closest hit that is not inside a ghost
struct RayC final : CastRayCollector
{
	const RRayCast &ray; RayCastResult best; bool hit = false; explicit RayC(const RRayCast &r) : ray(r) { }
	void AddHit(const RayCastResult &r) override { if (r.mFraction >= GetEarlyOutFraction()) return; if (gGhostN) { const Body *b = bodyOf(r.mBodyID.GetIndexAndSequenceNumber()); if (b && b->IsStatic() && inGhost(Vec3(ray.GetPointOnRay(r.mFraction)))) return; } hit = true; best = r; UpdateEarlyOutFraction(r.mFraction); }
};
static uint32 hitOut(float *o, const BodyID &id, const SubShapeID &ss, float f, Vec3Arg p, Vec3Arg d)
{
	const uint32 v = id.GetIndexAndSequenceNumber(); const Body *b = bodyOf(v); if (!b) return 0; Vec3 n = b->GetWorldSpaceSurfaceNormal(ss, RVec3(p)); uint32 s, t; resolve(*b, ss, s, t); uint32 *u = reinterpret_cast<uint32 *>(o); u[0] = v; o[1] = f; const bool back = n.Dot(d) > 0; if (back) n = -n; put(o + 2, n); u[5] = s; u[6] = t; u[7] = back; put(o + 8, p); return v;
}
constexpr uint OUTQ = 1024; ///< query results start here in io, ignore ids at 0
API uint32 g_ray(float ox, float oy, float oz, float dx, float dy, float dz, uint32 mask, uint nIgnore)
{
	const RRayCast r(RVec3(ox, oy, oz), Vec3(dx, dy, dz)); if (!good(Vec3(r.mOrigin), r.mDirection)) return 0; RayC c(r); RayCastSettings s; s.SetBackFaceMode(EBackFaceMode::CollideWithBackFaces); IgnoreF ig; ig.ids = U(0); ig.n = nIgnore; gNQ->CastRay(r, s, c, BroadF(mask), LayerF(mask), ig);
	if (!c.hit) return 0; return hitOut(gIO + OUTQ, c.best.mBodyID, c.best.mSubShapeID2, c.best.mFraction, Vec3(r.GetPointOnRay(c.best.mFraction)), r.mDirection);
}
/// n rays at in: [ox oy oz dx dy dz | mask u32 | ignore id u32]; out: [id u32, fraction, nx ny nz, surface u32, sub u32, back u32]; any != 0: only "is it blocked" (id = body or 0, no normal)
API void g_rays(uint n, const float *in, float *out, int any)
{
	RayCastSettings s; s.SetBackFaceMode(EBackFaceMode::CollideWithBackFaces); for (uint i = 0; i < n; ++i, in += 8, out += 8)
	{
		const uint32 *u = reinterpret_cast<const uint32 *>(in); uint32 *w = reinterpret_cast<uint32 *>(out); const RRayCast r(RVec3(V(in)), V(in + 3)); if (!good(Vec3(r.mOrigin), r.mDirection)) { w[0] = 0; out[1] = 1; continue; } IgnoreF ig; ig.ids = u + 7; ig.n = u[7] ? 1 : 0;
		if (any) { AnyF c; gNQ->CastRay(r, s, c, BroadF(u[6]), LayerF(u[6]), ig); w[0] = c.hit; out[1] = c.hit ? 0 : 1; continue; }
		RayC c(r); gNQ->CastRay(r, s, c, BroadF(u[6]), LayerF(u[6]), ig); if (!c.hit) { w[0] = 0; out[1] = 1; continue; } float tmp[11]; hitOut(tmp, c.best.mBodyID, c.best.mSubShapeID2, c.best.mFraction, Vec3(r.GetPointOnRay(c.best.mFraction)), r.mDirection); memcpy(out, tmp, 32);
	}
}
API uint g_ray_all(float ox, float oy, float oz, float dx, float dy, float dz, uint32 mask, uint nIgnore)
{
	const RRayCast r(RVec3(ox, oy, oz), Vec3(dx, dy, dz)); if (!good(Vec3(r.mOrigin), r.mDirection)) return 0; static AllHitCollisionCollector<CastRayCollector> c; c.Reset(); RayCastSettings s; s.SetBackFaceMode(EBackFaceMode::CollideWithBackFaces); s.mTreatConvexAsSolid = true; IgnoreF ig; ig.ids = U(0); ig.n = nIgnore; gNQ->CastRay(r, s, c, BroadF(mask), LayerF(mask), ig); c.Sort();
	uint n = 0; for (const RayCastResult &h : c.mHits) { if (n >= 256) break; hitOut(gIO + OUTQ + n * 12, h.mBodyID, h.mSubShapeID2, h.mFraction, Vec3(r.GetPointOnRay(h.mFraction)), r.mDirection); ++n; } return n;
}
struct SweepC final : CastShapeCollector { ShapeCastResult best; bool hit = false; void AddHit(const ShapeCastResult &r) override { const float f = r.GetEarlyOutFraction(); if (f >= GetEarlyOutFraction()) return; if (gGhostN) { const Body *b = bodyOf(r.mBodyID2.GetIndexAndSequenceNumber()); if (b && b->IsStatic() && inGhost(r.mContactPointOn2)) return; } hit = true; best = r; UpdateEarlyOutFraction(f); } };
static uint32 sweep(const Shape *sh, Mat44Arg at, Vec3Arg d, uint32 mask, uint nIgnore, float *o)
{
	if (!good(at.GetTranslation(), d)) return 0; ShapeCastSettings s; s.mBackFaceModeTriangles = EBackFaceMode::CollideWithBackFaces; s.mReturnDeepestPoint = true; SweepC c; IgnoreF ig; ig.ids = U(0); ig.n = nIgnore; gNQ->CastShape(RShapeCast(sh, Vec3::sOne(), RMat44(at), d), s, RVec3::sZero(), c, BroadF(mask), LayerF(mask), ig); if (!c.hit) return 0;
	const uint32 id = c.best.mBodyID2.GetIndexAndSequenceNumber(); const Body *b = bodyOf(id); if (!b) return 0; uint32 su, t; resolve(*b, c.best.mSubShapeID2, su, t); uint32 *u = reinterpret_cast<uint32 *>(o); u[0] = id; o[1] = c.best.mFraction; Vec3 n = (-c.best.mPenetrationAxis).NormalizedOr(-d.NormalizedOr(Vec3::sAxisY())); put(o + 2, n); u[5] = su; u[6] = t; o[7] = c.best.mPenetrationDepth; put(o + 8, c.best.mContactPointOn2); return id;
}
API uint32 g_sphere(float ox, float oy, float oz, float dx, float dy, float dz, float r, uint32 mask, uint nIgnore) { SphereShape sh(fin(r, 0.001f, 0.001f, 1000)); sh.SetEmbedded(); return sweep(&sh, Mat44::sTranslation(Vec3(ox, oy, oz)), Vec3(dx, dy, dz), mask, nIgnore, gIO + OUTQ); }
/// io[64..] pos3 quat4 dir·max3
API uint32 g_sweep(const Shape *sh, uint32 mask, uint nIgnore) { const float *p = gIO + 64; return sweep(sh, Mat44::sRotationTranslation(Q(p + 3), V(p)).PreTranslated(sh->GetCenterOfMass()), V(p + 7), mask, nIgnore, gIO + OUTQ); }
struct TouchC final : CollideShapeCollector { bool hit = false; void AddHit(const CollideShapeResult &r) override { hit = true; ForceEarlyOut(); } };
static uint touch(const Shape *sh, Mat44Arg at, uint32 mask, uint nIgnore)
{
	if (!good(at.GetTranslation(), Vec3::sZero())) return 0; static AllHitCollisionCollector<CollideShapeBodyCollector> c; c.Reset(); const LayerF lf(mask); IgnoreF ig; ig.ids = U(0); ig.n = nIgnore; gSys->GetBroadPhaseQuery().CollideAABox(sh->GetWorldSpaceBounds(at, Vec3::sOne()), c, BroadF(mask), lf); CollideShapeSettings s; s.mBackFaceMode = EBackFaceMode::CollideWithBackFaces; uint n = 0;
	for (const BodyID &id : c.mHits) { if (!ig.ShouldCollide(id)) continue; const Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b || n >= 8192) continue; TouchC t; b->GetTransformedShape().CollideShape(sh, Vec3::sOne(), RMat44(at), s, RVec3(at.GetTranslation()), t); if (t.hit) U(OUTQ)[n++] = id.GetIndexAndSequenceNumber(); } return n;
}
API uint g_overlap(float x, float y, float z, float r, uint32 mask, uint nIgnore) { SphereShape sh(fin(r, 0.001f, 0.001f, 5000)); sh.SetEmbedded(); return touch(&sh, Mat44::sTranslation(Vec3(x, y, z)), mask, nIgnore); }
API uint g_touch(const Shape *sh, uint32 mask, uint nIgnore) { const float *p = gIO + 64; return touch(sh, Mat44::sRotationTranslation(Q(p + 3), V(p)).PreTranslated(sh->GetCenterOfMass()), mask, nIgnore); }

// ------------------------------------------------------------------ explosion: io out per body [id, distance, strength 0..1, open 0..1, impulse, dx, dy, dz]
API uint g_blast(float x, float y, float z, float R, float J, uint32 mask, uint nIgnore)
{
	const Vec3 c(x, y, z); if (!good(c, c)) return 0; R = fin(R, 0, 0, 2000); J = fin(J, 0, -1e7f, 1e7f); if (R <= 0) return 0; static AllHitCollisionCollector<CollideShapeBodyCollector> col; col.Reset(); IgnoreF ig; uint32 ign[16]; ig.n = min(nIgnore, 16u); memcpy(ign, gIO, ig.n * 4); ig.ids = ign; gSys->GetBroadPhaseQuery().CollideSphere(c, R, col, BroadF(mask), LayerF(mask)); uint n = 0;
	for (const BodyID &id : col.mHits)
	{
		if (n >= 4096 || !ig.ShouldCollide(id)) continue; Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b) continue; const AABox bb = b->GetWorldSpaceBounds(); const Vec3 com = bb.GetCenter(), near = Vec3::sClamp(c, bb.mMin, bb.mMax); const float d = (near - c).Length(); if (d >= R) continue; const Vec3 dir = (com - c).NormalizedOr(Vec3::sAxisY()), e = bb.GetSize();
		// how much of the body the blast sees: centre, top and near point
		float open = 1; if (d > 0.35f) { int free = 0; const Vec3 t[3] = { com, Vec3(com.GetX(), bb.mMax.GetY() - 0.05f * e.GetY(), com.GetZ()), near }; for (const Vec3 &q : t) { const Vec3 v = q - c; const float l = v.Length(); if (l < 0.1f || !rayBlocked(c, v * ((l - 0.08f) / l), L_WORLD)) ++free; } open = 0.03f + 0.97f / 3 * float(free); } // a little comes round the corner
		const float f = Square(1 - d / R), k = f * open, area = Clamp(fabsf(dir.GetX()) * e.GetY() * e.GetZ() + fabsf(dir.GetY()) * e.GetX() * e.GetZ() + fabsf(dir.GetZ()) * e.GetX() * e.GetY(), 0.002f, 7.0f); float j = J * k * area;
		if (b->IsDynamic() && b->IsInBroadPhase()) { const float im = b->GetMotionPropertiesUnchecked()->GetInverseMassUnchecked(); j = min(j, 38.0f / max(im, 1e-6f)); if (layerOf(*b) == L_RAGDOLL) j = min(j, J * k / max(im * 65.0f, 1e-6f)); /* a body flies as one, not hands first */ const Vec3 up = (dir + Vec3(0, 0.25f, 0)).Normalized(); gBI->AddImpulse(id, up * j, RVec3(Vec3(b->GetCenterOfMassPosition()) * 0.72f + near * 0.28f)); if (X(*b).size < 0.25f) autoCcd(*b); }
		float *o = gIO + OUTQ + n++ * 8; U(OUTQ)[(n - 1) * 8] = id.GetIndexAndSequenceNumber(); o[1] = d; o[2] = f; o[3] = open; o[4] = j; put(o + 5, dir);
	}
	return n;
}

// ------------------------------------------------------------------ walking bodies
struct Walker final : CharacterContactListener
{
	Ref<CharacterVirtual> cv; ShapeRefC full, lite; uint32 proxy = 0; float r, h, mass, push = 1, stepUp = 0.38f, down = 0.42f, light = PUSHED; uint32 mask; Vec3 carry = Vec3::sZero(), pos, vel = Vec3::sZero(); bool ground = false, simple = false, on = true; uint32 gBody = 0, gSurf = 0, gSub = 0; Vec3 gN = Vec3::sAxisY(), gV = Vec3::sZero(); float gW = 0; uint32 wBody = 0, wSurf = 0; Vec3 wN = Vec3::sZero(), wP = Vec3::sZero(); float wV = 0; Vec3 want = Vec3::sZero();
	uint32 pBody = 0, tLean = 0; Vec3 pAt = Vec3::sZero(); float land = 0, load = 0, pV = 0, bump = 0;
	void OnAdjustBodyVelocity(const CharacterVirtual *, const Body &b, Vec3 &v, Vec3 &) override { const float *c = X(b).conv; v += V(c); }
	bool OnContactValidate(const CharacterVirtual *, const CharacterContact &c) override
	{
		const Body *b = bodyOf(c.mBodyB.GetIndexAndSequenceNumber()); if (!b) return true; const uint32 l = layerOf(*b); if (l == L_RAGDOLL) return false; if (b->IsDynamic() && X(*b).mass < light && !X(*b).joints)
		{
			// light things are knocked aside; but what is big enough and really under the soles (loose plank, chair, door on the floor) carries a person
			if (X(*b).mass < 1.8f || c.mContactNormal.GetY() < 0.72f || c.mDistance < -0.1f) return false; const Vec3 e = b->GetShape()->GetLocalBounds().GetSize(); if (e.GetX() + e.GetY() + e.GetZ() - e.ReduceMin() - e.ReduceMax() < 0.18f) return false;
		} if (!b->IsStatic() && (l == L_VEHICLE || b->IsDynamic()) && c.mLinearVelocity.Dot(c.mContactNormal) > (l == L_VEHICLE ? 1.4f : 2.5f)) return false; /* being hit is the business of the capsule in the world, not a gentle push */ if (X(*b).flags & X_BROKEN && gTick - X(*b).tBroke < 60) return false; if (gGhostN && b->IsStatic() && inGhost(Vec3(c.mPosition))) return false; return true;
	}
	void OnContactAdded(const CharacterVirtual *, const CharacterContact &c, CharacterContactSettings &s) override { const Body *b = bodyOf(c.mBodyB.GetIndexAndSequenceNumber()); s.mCanReceiveImpulses = false; if (b && layerOf(*b) == L_CHARACTER) s.mCanPushCharacter = false; }
	void OnContactPersisted(const CharacterVirtual *a, const CharacterContact &c, CharacterContactSettings &s) override { OnContactAdded(a, c, s); }
};
static ShapeRefC capsule(float r, float h) { const float hh = max(0.01f, h * 0.5f - r); return new RotatedTranslatedShape(Vec3(0, hh + r, 0), Quat::sIdentity(), new CapsuleShape(hh, r)); }
static ShapeRefC lite(const Walker &w) { return new CylinderShape(max(0.08f, (w.h - w.stepUp) * 0.5f), w.r, 0.03f); }
static void place(Walker &w, float dt)
{
	Body *b = bodyOf(w.proxy); if (!b || !b->IsInBroadPhase()) return; const RVec3 p(w.pos + Vec3(0, 0.02f, 0)); if (dt > 0) drive(*b, p, Quat::sIdentity(), dt); else { gBI->SetPositionAndRotation(b->GetID(), p, Quat::sIdentity(), EActivation::Activate); gBI->SetLinearVelocity(b->GetID(), Vec3::sZero()); snap(*b); }
}
API Walker *g_walk_new(float x, float y, float z, float r, float h, float mass, uint32 mask, uint32 proxyLayer, int simple)
{
	r = fin(r, 0.3f, 0.05f, 5); h = fin(h, 1.75f, 0.1f, 50); mass = fin(mass, 75, 1, 1e5f); Walker *w = new Walker(); w->r = r; w->h = h; w->mass = mass; w->mask = mask; w->pos = Vec3(x, y, z); w->simple = simple != 0; w->full = capsule(r, h); BodyCreationSettings s(capsule(r * 0.94f, h * 0.985f), RVec3(x, y + 0.02f, z), Quat::sIdentity(), EMotionType::Kinematic, proxyLayer); s.mAllowSleeping = true; s.mMotionQuality = EMotionQuality::Discrete;
	Body *b = createGameBody(s); if (b) { w->proxy = b->GetID().GetIndexAndSequenceNumber(); initExt(*b, mass, 18); snap(*b); gBI->AddBody(b->GetID(), EActivation::Activate); }
	if (simple) { w->lite = lite(*w); return w; }
	CharacterVirtualSettings cs; cs.mMass = mass; cs.mMaxStrength = 260; cs.mShape = w->full; cs.mMaxSlopeAngle = DegreesToRadians(50.0f); cs.mPredictiveContactDistance = 0.08f; cs.mCharacterPadding = 0.02f; cs.mPenetrationRecoverySpeed = 0.7f; cs.mEnhancedInternalEdgeRemoval = true; cs.mMaxNumHits = 96; cs.mHitReductionCosMaxAngle = 0.99f; cs.mSupportingVolume = Plane(Vec3::sAxisY(), -r * 0.92f);
	w->cv = new CharacterVirtual(&cs, RVec3(x, y, z), Quat::sIdentity(), 0, gSys); w->cv->SetListener(w); return w;
}
API uint32 g_walk_body(Walker *w) { return w->proxy; }
API void g_walk_free(Walker *w) { if (w->proxy) g_remove(w->proxy); w->cv = nullptr; delete w; }
API void g_walk_set(Walker *w, float push, float stepUp, float down, float light, uint32 mask) { w->push = fin(push, 1, 0, 100); w->stepUp = fin(stepUp, 0.38f, 0, 3); w->down = fin(down, 0.42f, 0, 3); w->light = fin(light, PUSHED, 0, 1e6f); w->mask = mask; }
struct WalkF final : BodyFilter { BodyID self; bool ShouldCollide(const BodyID &b) const override { return b != self; } bool ShouldCollideLocked(const Body &b) const override { return !b.IsSensor(); } };
API void g_walk_place(Walker *w, float x, float y, float z) { w->pos = Vec3(x, y, z); w->vel = w->carry = Vec3::sZero(); w->ground = false; w->gBody = 0; place(*w, 0); if (w->cv) { w->cv->SetPosition(RVec3(x, y, z)); w->cv->SetLinearVelocity(Vec3::sZero()); WalkF bf; bf.self = BodyID(w->proxy); w->cv->RefreshContacts(BroadF(w->mask), LayerF(w->mask), bf, {}, *gTemp); } }
API void g_walk_enable(Walker *w, int on) { w->on = on != 0; g_enable(w->proxy, on); if (on) place(*w, 0); }
/// crouch / stand up; 0 when there is no head room
API int g_walk_height(Walker *w, float h)
{
	if (!(h > 0.05f && h < 50)) return 0; if (fabsf(h - w->h) < 0.005f) return 1; ShapeRefC s = capsule(w->r, h); if (w->cv) { WalkF bf; bf.self = BodyID(w->proxy); if (!w->cv->SetShape(s, h > w->h ? 0.04f : FLT_MAX, BroadF(w->mask), LayerF(w->mask), bf, {}, *gTemp)) return 0; } else { if (h > w->h) { CapsuleShape t(max(0.01f, (h - w->stepUp) * 0.5f - w->r * 0.9f), w->r * 0.9f); t.SetEmbedded(); U(0)[0] = w->proxy; if (touch(&t, Mat44::sTranslation(w->pos + Vec3(0, (h + w->stepUp) * 0.5f, 0)), w->mask & (L_WORLD | L_GLASS | L_VEHICLE), 1)) return 0; } const float o = w->h; w->h = h; w->lite = lite(*w); w->h = o; }
	w->full = s; w->h = h; if (w->proxy) gBI->SetShape(BodyID(w->proxy), capsule(w->r * 0.94f, h * 0.985f), false, EActivation::DontActivate); return 1;
}
/// leans on a body with the strength of a person. Low things slide (force near the centre of mass), tall ones may topple. n points into the body
static void shove(Walker &w, const Body &b, Vec3Arg n, Vec3Arg point, float F, float dt)
{
	const Vec3 com(b.GetCenterOfMassPosition()); const AABox bb = b.GetWorldSpaceBounds(); const Vec3 e = bb.GetSize(); const bool tall = e.GetY() > 1.8f * min(e.GetX(), e.GetZ()); Vec3 at = point; const float y = Clamp(point.GetY(), bb.mMin.GetY(), w.pos.GetY() + 0.75f * w.h); at.SetY(com.GetY() + (y - com.GetY()) * (tall ? 0.8f : 0.15f));
	const float dv = 0.95f * (w.want + w.gV).Dot(n) - b.GetPointVelocity(RVec3(at)).Dot(n); if (dv <= 0) return; gBI->AddImpulse(b.GetID(), n * min(F * dt, 0.6f * dv / max(1e-6f, invMassAt(b, at - com, n))), RVec3(at));
}
struct LeanC final : CollideShapeCollector { uint32 id[24]; Vec3 at[24]; uint n = 0; void AddHit(const CollideShapeResult &r) override { const uint32 k = r.mBodyID2.GetIndexAndSequenceNumber(); for (uint i = 0; i < n; ++i) if (id[i] == k) return; if (n < 24) { id[n] = k; at[n++] = r.mContactPointOn2; } } };
/// who walks into something leans on everything the body touches: a pile of crates gets the strength shared out over its crates, more at chest height than at the feet, and tips over. The first touch also hands over a third of the momentum (a run overturns what a walk only shakes)
static void lean(Walker &w, uint32 id, Vec3Arg dir, Vec3Arg point, Vec3Arg before, float dt)
{
	const Body *b = bodyOf(id); if (!b || !b->IsDynamic() || w.push <= 0 || (X(*b).flags & X_NOPUSH)) return; Vec3 n(dir.GetX(), 0, dir.GetZ()); const float l = n.Length(); if (l < 0.3f) return; n /= l;
	if (w.tLean + 6 < gTick) w.bump = 0.35f * w.mass * w.push * max(0.0f, before.Dot(n) - 0.4f); w.tLean = gTick;
	LeanC c; if (b->GetWorldSpaceBounds().GetSize().GetY() < 0.75f * w.h) { WalkF bf; bf.self = BodyID(w.proxy); const uint32 m = w.mask & (L_DYNAMIC | L_VEHICLE | L_DEBRIS); CollideShapeSettings cs; cs.mActiveEdgeMode = EActiveEdgeMode::CollideWithAll; gNQ->CollideShape(w.full, Vec3::sOne(), RMat44::sTranslation(RVec3(w.pos + n * 0.07f + Vec3(0, 0.04f, 0))).PreTranslated(w.full->GetCenterOfMass()), cs, RVec3::sZero(), c, BroadF(m), LayerF(m), bf); }
	struct S { const Body *b; Vec3 at; float k; } g[24]; uint k = 0; float sum = 0, mass = 0; bool awake = false; for (uint i = 0; i < c.n; ++i)
	{
		const Body *q = bodyOf(c.id[i]); if (!q || !q->IsDynamic() || (c.id[i] == w.gBody && c.id[i] != id) || (X(*q).flags & X_NOPUSH) || (X(*q).mass < w.light && c.id[i] != id)) continue; const AABox bb = q->GetWorldSpaceBounds(); const float y0 = max(bb.mMin.GetY(), w.pos.GetY()), y1 = min(bb.mMax.GetY(), w.pos.GetY() + 0.85f * w.h); if (y1 - y0 < 0.03f && c.id[i] != id) continue;
		const float y = 0.5f * (y0 + y1), f = max(0.03f, y1 - y0) * (0.4f + max(0.0f, y - w.pos.GetY()) / w.h); g[k++] = { q, Vec3(c.at[i].GetX(), y, c.at[i].GetZ()), f }; sum += f; mass += X(*q).mass; awake |= q->IsActive();
	}
	if (k < 2) { k = 1; g[0] = { b, point, 1 }; sum = 1; mass = X(*b).mass; awake = b->IsActive(); }
	const float hit = min(w.bump, 3000.0f * w.push * dt), F = 300.0f * w.push + hit / dt; if (!awake && 300.0f * w.push < 0.25f * 9.81f * mass && w.bump < 0.4f * mass) return; w.bump -= hit; for (uint i = 0; i < k; ++i) shove(w, *g[i].b, n, g[i].at, F * g[i].k / sum, dt);
}
/// the weight of a person acts on whatever it stands on (raft, plank, seesaw, car), and so does the momentum of its landing, spread over a tenth of a second.
/// It is the apparent weight m·(g + a) of somebody who moves with the ground; the share of the masses as step width keeps a heavy man on a light plank stable and leaves nothing in free fall (a jolt from below is not answered with more weight: one tick late it would pump the bounce)
static void press(Walker &w, Vec3Arg at, float fell, float dt)
{
	Body *b = w.ground ? bodyOf(w.gBody) : nullptr; if (!b || !b->IsDynamic() || !b->IsInBroadPhase() || b->GetMotionPropertiesUnchecked()->GetGravityFactor() == 0) { w.pBody = 0; w.land = w.load = 0; return; }
	const Ext &x = X(*b); const bool fresh = w.gBody != w.pBody; if (fresh && !w.pBody) w.land = w.load = 0; w.land = min(w.land + w.mass * Clamp(fell, 0.0f, 12.0f), w.mass * 12);
	if (!b->IsActive()) { if ((!fresh && w.land < 20 && (at - w.pAt).LengthSq() < 0.03f) || x.mass > 40 * w.mass) return; gBI->ActivateBody(b->GetID()); w.pAt = at; } else if (fresh) w.pAt = at;
	const float v = b->GetPointVelocity(RVec3(at)).GetY(), a = fresh ? 0 : Clamp((v - w.pV) / dt, -9.81f, 0.0f), k = 1 / (1 + w.mass * invMassAt(*b, at - Vec3(b->GetCenterOfMassPosition()), Vec3::sAxisY())), part = w.land * min(1.0f, dt * 10); w.pBody = w.gBody; w.pV = v; w.land -= part;
	w.load += k * (w.mass * (9.81f + a) + part / dt - w.load); if (!x.joints) w.load = min(w.load, 160 * x.mass); b->AddForce(Vec3(0, -w.load, 0), RVec3(at)); X(*b).tLoad = gTick;
}
static void walkOut(Walker &w)
{
	float *o = gIO + OUTQ; uint32 *u = U(OUTQ); put(o, w.pos); put(o + 3, w.vel); u[6] = w.ground; put(o + 7, w.gN); u[10] = w.gBody; u[11] = w.gSurf; put(o + 12, w.gV); o[15] = w.gW; u[16] = w.wBody; u[17] = w.wSurf; put(o + 18, w.wN); put(o + 21, w.wP); o[24] = w.wV; put(o + 25, w.carry); u[28] = w.gSub;
}
static void walkSimple(Walker &w, Vec3Arg v, float dt)
{
	// one or two capsule sweeps against walls plus one ray to the ground: half the cost of the full character
	WalkF bf; bf.self = BodyID(w.proxy); const BroadF bpf(w.mask); const LayerF lf(w.mask); const Vec3 p0 = w.pos, before = w.vel; if (w.gBody) { const Body *g = bodyOf(w.gBody); if (g && !g->IsStatic()) w.gV = g->GetPointVelocity(RVec3(w.pos)); else if (!g) w.gV = Vec3::sZero(); } const Vec3 carried = w.gV; Vec3 d(v.GetX() + w.gV.GetX(), 0, v.GetZ() + w.gV.GetZ()); d *= dt; w.wBody = 0; const float lift = w.stepUp + max(0.08f, (w.h - w.stepUp) * 0.5f) + 0.005f;
	for (int it = 0; it < 2 && d.LengthSq() > 1e-9f; ++it)
	{
		ShapeCastSettings s; s.mBackFaceModeTriangles = EBackFaceMode::IgnoreBackFaces; s.mReturnDeepestPoint = true; SweepC c; const float len = d.Length(); const Vec3 dir = d / len; gNQ->CastShape(RShapeCast(w.lite, Vec3::sOne(), RMat44::sTranslation(RVec3(w.pos + Vec3(0, lift, 0))), dir * (len + 0.02f)), s, RVec3::sZero(), c, bpf, lf, bf);
		if (!c.hit) { w.pos += d; break; } Vec3 n = (-c.best.mPenetrationAxis).NormalizedOr(-dir); n = Vec3(n.GetX(), 0, n.GetZ()).NormalizedOr(-dir); const float go = max(0.0f, c.best.mFraction * (len + 0.02f) - 0.02f); w.pos += dir * min(go, len); if (c.best.mPenetrationDepth > 0) w.pos += n * min(c.best.mPenetrationDepth, 0.04f);
		if (it == 0) { w.wBody = c.best.mBodyID2.GetIndexAndSequenceNumber(); w.wN = n; w.wP = c.best.mContactPointOn2; w.wV = max(0.0f, -v.Dot(n)); if (const Body *b = bodyOf(w.wBody)) { uint32 t; resolve(*b, c.best.mSubShapeID2, w.wSurf, t); if (b->IsDynamic()) lean(w, w.wBody, -n, w.wP, before, dt); } } d = dir * max(0.0f, len - go); d -= n * min(0.0f, d.Dot(n));
	}
	const bool was = w.ground; const float top = w.stepUp + 0.15f, fall = v.GetY() <= 0.1f ? (was ? w.down : 0.02f - min(0.0f, v.GetY()) * dt) : 0; const RRayCast ray(RVec3(w.pos + Vec3(0, top, 0)), Vec3(0, -(top + fall), 0)); RayC rc(ray); RayCastSettings rs; gNQ->CastRay(ray, rs, rc, bpf, lf, bf); w.ground = false; w.gBody = 0; w.gV = Vec3::sZero(); w.gW = 0;
	if (rc.hit && v.GetY() <= 0.1f) if (const Body *b = bodyOf(rc.best.mBodyID.GetIndexAndSequenceNumber()))
	{
		const Vec3 hp(ray.GetPointOnRay(rc.best.mFraction)); const Vec3 n = b->GetWorldSpaceSurfaceNormal(rc.best.mSubShapeID2, RVec3(hp)); if (n.GetY() > 0.6f) { w.ground = true; const float up = hp.GetY() - w.pos.GetY(); w.pos.SetY(up > 0 ? w.pos.GetY() + min(up, max(0.045f, up * 0.35f)) : was ? w.pos.GetY() + max(up, min(-0.06f, up * 0.4f)) : hp.GetY()); w.gN = n; w.gBody = rc.best.mBodyID.GetIndexAndSequenceNumber(); resolve(*b, rc.best.mSubShapeID2, w.gSurf, w.gSub); if (!b->IsStatic()) { w.gV = b->GetPointVelocity(RVec3(w.pos)); w.gW = b->GetAngularVelocity().GetY(); } }
	}
	if (w.ground && w.gBody) press(w, w.pos, was ? 0 : -v.GetY() + min(0.0f, w.gV.GetY()), dt); else w.pBody = 0; if (!w.ground) w.pos += Vec3(0, v.GetY() * dt, 0); w.vel = (w.pos - p0) / dt - carried; if (!w.ground) w.vel.SetY(v.GetY()); if (w.ground) w.vel.SetY(0);
}
/// the capsule hangs on an edge (stairs downwards, kerbs): floor when there is walkable ground within reach or most of the weight is still on the edge
static void edgeFloor(Walker &w, const CharacterVirtual &c, const BroadF &bpf, const LayerF &lf, const WalkF &bf)
{
	const auto ray = [&](Vec3Arg from, float len) { const RRayCast r(RVec3(from), Vec3(0, -len, 0)); RayC rc(r); RayCastSettings rs; gNQ->CastRay(r, rs, rc, bpf, lf, bf); if (!rc.hit) return false; const Body *b = bodyOf(rc.best.mBodyID.GetIndexAndSequenceNumber()); if (!b) return false; const Vec3 n = b->GetWorldSpaceSurfaceNormal(rc.best.mSubShapeID2, r.GetPointOnRay(rc.best.mFraction)); if (n.GetY() < 0.643f) return false; w.gN = n; w.ground = true; return true; };
	if (ray(w.pos + Vec3(0, 0.15f, 0), 0.15f + w.down)) return; const CharacterContact *k = nullptr; for (const CharacterContact &q : c.GetActiveContacts()) if (q.mHadCollision && !q.mWasDiscarded && (!k || q.mContactNormal.GetY() > k->mContactNormal.GetY())) k = &q;
	if (k && k->mContactNormal.GetY() > 0.75f) { const Vec3 h = Vec3(k->mContactNormal.GetX(), 0, k->mContactNormal.GetZ()).NormalizedOr(Vec3::sZero()); ray(Vec3(k->mPosition) + Vec3(0, 0.1f, 0) - h * 0.05f, 0.2f); }
}
/// v = desired horizontal velocity relative to the ground + own vertical velocity. Results in io[1024…] (walkOut)
API void g_walk(Walker *wp, float vx, float vy, float vz, float dt)
{
	Walker &w = *wp; if (!w.on) { walkOut(w); return; } const Vec3 v(vx, vy, vz); w.want = v; if (w.simple) { walkSimple(w, v, dt); place(w, dt); walkOut(w); return; }
	CharacterVirtual &c = *w.cv; const BroadF bpf(w.mask); const LayerF lf(w.mask); WalkF bf; bf.self = BodyID(w.proxy); const ShapeFilter sf; const Vec3 g(0, -9.81f, 0), p0(c.GetPosition()); c.SetMaxStrength(260 * w.push); c.SetMass(w.mass);
	const bool was = w.ground, jump = vy > 0.1f; const Vec3 before = w.vel; Vec3 u = v; if (was && !jump)
	{
		c.UpdateGroundVelocity(); w.gV = c.GetGroundVelocity(); const Body *b = bodyOf(w.gBody); w.gW = b && !b->IsStatic() ? b->GetAngularVelocity().GetY() : 0; const Vec3 n = w.gN; u.SetY(n.GetY() > 0.6f ? -(n.GetX() * vx + n.GetZ() * vz) / n.GetY() : 0); u += w.gV; w.carry = Vec3(w.gV.GetX(), 0, w.gV.GetZ());
	}
	else { u += w.carry; w.gV = Vec3::sZero(); w.gW = 0; }
	CharacterVirtual::ExtendedUpdateSettings es; es.mWalkStairsStepUp = Vec3(0, w.stepUp, 0); es.mStickToFloorStepDown = jump ? Vec3::sZero() : Vec3(0, -w.down, 0); es.mWalkStairsMinStepForward = 0.02f; es.mWalkStairsStepForwardTest = 0.15f; if (jump) es.mWalkStairsStepUp = Vec3::sZero();
	const auto go = [&]() { c.SetLinearVelocity(u); c.ExtendedUpdate(dt, g, es, bpf, lf, bf, sf, *gTemp); if (was && !jump && !c.IsSupported()) c.StickToFloor(Vec3(0, -w.down, 0), bpf, lf, bf, sf, *gTemp); };
	go(); if (was && !jump && c.IsSupported() && float(c.GetGroundPosition().GetY()) > p0.GetY() + w.stepUp + 0.02f) { c.SetPosition(RVec3(p0)); es.mWalkStairsStepUp = Vec3::sZero(); go(); } // round soles would climb higher than a step
	w.pos = Vec3(c.GetPosition()); const CharacterBase::EGroundState gs = c.GetGroundState(); w.ground = gs == CharacterBase::EGroundState::OnGround; w.gN = c.GetGroundNormal(); if (gs == CharacterBase::EGroundState::OnSteepGround && !jump) edgeFloor(w, c, bpf, lf, bf); if (jump && w.pos.GetY() > p0.GetY() + 1e-4f) w.ground = false; const Vec3 real = (w.pos - p0) / dt; w.vel = Vec3(real.GetX() - (was && !jump ? w.gV.GetX() : w.carry.GetX()), c.GetLinearVelocity().GetY() - (was && !jump ? u.GetY() : 0), real.GetZ() - (was && !jump ? w.gV.GetZ() : w.carry.GetZ()));
	if (!was || jump) { if (real.GetY() < vy - 0.5f && vy > 0) w.vel.SetY(min(real.GetY(), 0.0f)); else w.vel.SetY(w.ground ? 0 : vy); }
	w.wBody = 0; float best = 0, gy = -2, push = 0; uint32 pushId = 0; Vec3 pushN = Vec3::sZero(), pushAt = Vec3::sZero(); if (gs == CharacterBase::EGroundState::InAir) { w.gBody = 0; w.gSurf = 0; } else w.gBody = c.GetGroundBodyID().GetIndexAndSequenceNumber();
	for (const CharacterContact &k : c.GetActiveContacts())
	{
		if (!k.mHadCollision || k.mWasDiscarded) continue; const uint32 id = k.mBodyB.GetIndexAndSequenceNumber(); const Body *b = bodyOf(id); if (!b) continue; if (id == w.gBody && k.mSurfaceNormal.GetY() > gy) { gy = k.mSurfaceNormal.GetY(); resolve(*b, k.mSubShapeIDB, w.gSurf, w.gSub); }
		const float into = -(u - k.mLinearVelocity).Dot(k.mContactNormal); if (k.mContactNormal.GetY() < 0.6f && into > best) { best = into; w.wBody = id; w.wN = k.mContactNormal; w.wP = Vec3(k.mPosition); w.wV = into; uint32 t; resolve(*b, k.mSubShapeIDB, w.wSurf, t); } if (into > push && b->IsDynamic() && (id != w.gBody || k.mContactNormal.GetY() < 0.5f)) { /* the round soles touch the edge of a low crate: that is steep ground, but it is pushed all the same */ push = into; pushId = id; pushN = -k.mContactNormal; pushAt = Vec3(k.mPosition); }
	}
	if (pushId) lean(w, pushId, pushN, pushAt, before, dt); press(w, Vec3(c.GetGroundPosition()), was ? 0 : -vy, dt); if (w.ground && !was) w.carry = Vec3::sZero(); if (!w.ground) w.carry *= 1 / (1 + 0.15f * dt); place(w, dt); walkOut(w);
}

// ------------------------------------------------------------------ debug lines: [x y z rgba8] per vertex, two per line
struct Lines { float *o; uint n, cap; uint32 col; void add(Vec3Arg a, Vec3Arg b) { if (n + 2 > cap) return; put(o + n * 4, a); memcpy(o + n * 4 + 3, &col, 4); ++n; put(o + n * 4, b); memcpy(o + n * 4 + 3, &col, 4); ++n; } };
API uint g_debug(float x, float y, float z, float R, uint32 mask, float *out, uint cap)
{
	Lines L { out, 0, cap, 0 }; const Vec3 c(x, y, z); AllHitCollisionCollector<CollideShapeBodyCollector> col; gSys->GetBroadPhaseQuery().CollideSphere(c, R, col, BroadF(mask), LayerF(mask)); const AABox box(c - Vec3::sReplicate(R), c + Vec3::sReplicate(R));
	for (const BodyID &id : col.mHits)
	{
		const Body *b = bodyOf(id.GetIndexAndSequenceNumber()); if (!b) continue; const uint32 l = layerOf(*b); L.col = b->IsSensor() ? 0xff40ffff : b->IsStatic() ? (l == L_GLASS ? 0xffffd080 : 0xff808080) : b->IsKinematic() ? 0xffff60c0 : b->IsActive() ? 0xff30ff60 : 0xffb07030; const TransformedShape ts = b->GetTransformedShape();
		Shape::GetTrianglesContext ctx; ts.GetTrianglesStart(ctx, box, RVec3::sZero()); Float3 v[3 * 256]; const PhysicsMaterial *mat[256]; for (;;) { const int n = ts.GetTrianglesNext(ctx, 256, v, mat); if (!n) break; for (int i = 0; i < n; ++i) { const Vec3 p[3] = { Vec3(v[i * 3]), Vec3(v[i * 3 + 1]), Vec3(v[i * 3 + 2]) }; for (int e = 0; e < 3; ++e) L.add(p[e], p[(e + 1) % 3]); } }
		if (b->IsActive()) { L.col = 0xff00ffff; const Vec3 p(b->GetCenterOfMassPosition()); L.add(p, p + b->GetLinearVelocity() * 0.1f); }
	}
	L.col = 0xff2020ff; for (const Joint &j : gJ) if (j.c) { const Body *A = j.c->GetBody1(), *B = j.c->GetBody2(); const Vec3 p = Vec3((A->GetCenterOfMassTransform() * j.c->GetConstraintToBody1Matrix()).GetTranslation()); if ((p - c).LengthSq() < R * R) { if (!A->IsStatic()) L.add(Vec3(A->GetCenterOfMassPosition()), p); if (!B->IsStatic()) L.add(p, Vec3(B->GetCenterOfMassPosition())); } }
	L.col = 0xff00a0ff; for (uint i = 0; i < gGhostN; ++i) { const Ghost &g = gGhost[i]; const Quat q = g.qi.Conjugated(); Vec3 k[8]; for (int e = 0; e < 8; ++e) k[e] = g.c + q * (g.h * Vec3(e & 1 ? 1 : -1, e & 2 ? 1 : -1, e & 4 ? 1 : -1)); for (int e = 0; e < 8; ++e) for (int a = 1; a < 8; a <<= 1) if (!(e & a)) L.add(k[e], k[e | a]); }
	return L.n;
}
API void g_stats() { uint32 *u = U(0); const auto s = gSys->GetBodyStats(); u[0] = s.mNumBodies; u[1] = s.mNumBodiesStatic; u[2] = s.mNumActiveBodiesDynamic; u[3] = s.mNumActiveBodiesKinematic; u[4] = gJLive; u[5] = uint32(gShapes.size()); u[6] = gGhostN; u[7] = gFieldN; const struct mallinfo m = mallinfo(); u[8] = uint32(m.uordblks); u[9] = gShapeErr; u[10] = s.mNumBodiesDynamic; }
API void *g_malloc(uint n) { return malloc(n); }
API void g_free(void *p) { free(p); }
