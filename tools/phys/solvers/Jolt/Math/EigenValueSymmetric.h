// GARÚA, MIT. Three principal moments and their orthonormal axes.
// This entry point is only used for 3-by-3 rigid-body inertia tensors.
#pragma once
#include <cmath>
#include <limits>

JPH_NAMESPACE_BEGIN

template<class V, class M>
bool EigenValueSymmetric(const M &inertia, M &axes, V &moments)
{
    if (inertia.GetRows() != 3 || inertia.GetCols() != 3) return false;
    double tensor[3][3], basis[3][3] = {{1,0,0}, {0,1,0}, {0,0,1}};
    double scale = 0;
    for (int i = 0; i < 3; ++i)
        for (int j = 0; j < 3; ++j) {
            const double v = inertia(i,j);
            if (!std::isfinite(v)) return false;
            tensor[i][j] = v;
            scale += std::abs(v);
        }

    // Rotate away the largest remaining product of inertia, updating the
    // third axis separately. A unit rotation preserves the handedness.
    for (int pass = 0; pass < 32; ++pass) {
        int i = 0, j = 1;
        if (std::abs(tensor[0][2]) > std::abs(tensor[i][j])) j = 2;
        if (std::abs(tensor[1][2]) > std::abs(tensor[i][j])) { i = 1; j = 2; }
        const double cross = tensor[i][j];
        if (std::abs(cross) <= scale * 1.0e-14) {
            for (int a = 0; a < 3; ++a) {
                if (std::abs(tensor[a][a]) > std::numeric_limits<float>::max()) return false;
                moments[a] = static_cast<float>(tensor[a][a]);
                for (int b = 0; b < 3; ++b) axes(b,a) = static_cast<float>(basis[b][a]);
            }
            return true;
        }

        // tan(2 angle) = 2 cross / (moment_j - moment_i). Pick the
        // smaller rotation by using the non-cancelling half-angle root.
        const double d = tensor[j][j] - tensor[i][i];
        const double hyp = std::sqrt(d*d + 4*cross*cross);
        const double t = 2*cross / (d + std::copysign(hyp,d));
        const double c = 1 / std::sqrt(1 + t*t);
        const double s = c * t;
        const auto rotate = [c,s](double &x, double &y) {
            const double u = x;
            x = c*u - s*y;
            y = s*u + c*y;
        };
        const int k = 3 - i - j;
        rotate(tensor[k][i], tensor[k][j]);
        tensor[i][k] = tensor[k][i];
        tensor[j][k] = tensor[k][j];
        tensor[i][i] -= t*cross;
        tensor[j][j] += t*cross;
        tensor[i][j] = tensor[j][i] = 0;
        for (auto &axis : basis) rotate(axis[i], axis[j]);
    }
    return false;
}

JPH_NAMESPACE_END
