import Mathlib.Data.Nat.Prime.Infinite

theorem larger_prime :
    ∀ n : ℕ, ∃ p : ℕ,
      p.Prime ∧ n < p := by
  intro n
  obtain ⟨p, h, hp⟩ :=
    Nat.exists_infinite_primes (n + 1)
  exact ⟨p, hp, h⟩

theorem no_uniform_prime :
    ¬ (∃ p : ℕ, p.Prime ∧
       ∀ n : ℕ, n < p) := by
  rintro ⟨p, _, h⟩
  exact Nat.lt_irrefl p (h p)
