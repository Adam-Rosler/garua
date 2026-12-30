// GARÚA, MIT. Jolt-compatible entry point. Orthogonal triangularization
// for wheel inertia systems and small matrix inverses.
#pragma once
#include <cmath>
#include <cstddef>
#include <limits>
#include <vector>

JPH_NAMESPACE_BEGIN

template<class Left, class Right>
bool GaussianElimination(Left &a, Right &b, float tolerance = 1.0e-16f)
{
    using Index = std::size_t;
    const Index n = a.GetRows(), rhs = b.GetCols();
    if (a.GetCols() != n || b.GetRows() != n) return false;
    if (n == 0) return true;
    const Index width = n + rhs;
    if (width < n || n > std::numeric_limits<Index>::max() / sizeof(double) / width) return false;

    // Stack space covers the common 5-by-6 wheel + engine system. Keep
    // the complete augmented array in double precision until the last store.
    double local[144];
    std::vector<double> extra;
    if (width*n > 144) extra.resize(width*n);
    double *const data = extra.empty() ? local : extra.data();
    const auto row = [&](Index i) { return data + width*i; };
    for (Index i = 0; i < n; ++i) {
        for (Index j = 0; j < n; ++j) row(i)[j] = a(i, j);
        for (Index k = 0; k < rhs; ++k) row(i)[n+k] = b(i, k);
    }

    // Each Givens rotation maps the pair of column entries (u,v) onto
    // (length,0). Apply that same change of basis to every load vector.
    for (Index col = 0; col < n; ++col) {
        auto *pivot = row(col);
        double colScale = 0;
        for (Index i = 0; i < col; ++i) colScale += std::abs(row(i)[col]);
        for (Index i = col+1; i < n; ++i) {
            auto *lower = row(i);
            const double u = pivot[col], v = lower[col];
            if (v == 0) continue;
            const double length = std::sqrt(u*u + v*v);
            const double c = u / length, s = v / length;
            pivot[col] = length;
            lower[col] = 0;
            for (Index j = col+1; j < width; ++j) {
                const double x = pivot[j], y = lower[j];
                pivot[j] = c*x + s*y;
                lower[j] = c*y - s*x;
            }
        }
        const double floor = std::abs(tolerance) + n*std::numeric_limits<double>::epsilon()*colScale;
        if (!(std::abs(pivot[col]) > floor) || !std::isfinite(pivot[col])) return false;
    }

    for (Index i = n; i-- > 0;) {
        auto *r = row(i);
        for (Index k = n; k < width; ++k) {
            double sum = r[k];
            for (Index j = i+1; j < n; ++j) sum -= r[j]*row(j)[k];
            r[k] = sum / r[i];
            if (!(std::abs(r[k]) <= std::numeric_limits<float>::max())) return false;
        }
    }
    for (Index i = 0; i < n; ++i)
        for (Index k = 0; k < rhs; ++k)
            b(i, k) = static_cast<float>(row(i)[n+k]);
    return true;
}

JPH_NAMESPACE_END
