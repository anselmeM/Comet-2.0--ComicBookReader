import React from 'react';

import { ChevronLeft, Users } from 'lucide-react';

import Image from 'next/image';

import { FavouriteHero, heroAvatarClass } from '@/lib/dashboard';

interface FavouriteHeroesViewProps {
  favouriteHeroes: FavouriteHero[];

  setActiveView: (view: string) => void;
}

export const FavouriteHeroesView = ({
  favouriteHeroes,

  setActiveView,
}: FavouriteHeroesViewProps) => (
  <div className="space-y-12 animate-in fade-in duration-500 pb-20">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-6">
        <button
          onClick={() => setActiveView('dashboard')}
          className="p-4 bg-comet-surface border border-comet-border rounded-2xl hover:bg-comet-surface-2 transition-all text-comet-muted hover:text-comet-accent shadow-sm"
        >
          <ChevronLeft size={24} />
        </button>

        <div>
          <h2 className="text-3xl md:text-4xl font-black text-comet-text tracking-tighter italic">
            Favourite Heroes
          </h2>

          <p className="text-sm font-bold text-comet-muted uppercase tracking-widest mt-1">
            Discover your top rated characters
          </p>
        </div>
      </div>
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-10">
      {favouriteHeroes.map((hero) => (
        <div key={hero.id} className="group flex flex-col items-center gap-6 cursor-pointer">
          <div
            className={`relative w-32 h-32 md:w-40 md:h-40 rounded-full p-2 overflow-hidden transition-all duration-500 group-hover:-translate-y-3 group-hover:scale-105 border-2 border-transparent bg-comet-surface-2 group-hover:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.3)]`}
          >
            {hero.image ? (
              <Image
                src={hero.image}
                alt={hero.name}
                width={160}
                height={160}
                className="w-full h-full rounded-full object-cover opacity-95 group-hover:opacity-100 transition-all duration-500"
              />
            ) : (
              <div
                className={`w-full h-full flex items-center justify-center font-black text-4xl md:text-6xl ${heroAvatarClass(hero.name)}`}
              >
                {hero.name.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>

          <div className="text-center space-y-1">
            <h4 className="text-lg font-black text-comet-text group-hover:text-comet-accent transition-colors tracking-tight">
              {hero.name}
            </h4>

            <p className="text-[10px] font-black text-comet-muted uppercase tracking-widest">
              {hero.count} Comics
            </p>
          </div>
        </div>
      ))}

      {/* Add Hero Placeholder */}

      <div className="flex flex-col items-center gap-6 cursor-pointer group">
        <div className="w-32 h-32 md:w-40 md:h-40 rounded-full bg-comet-surface flex items-center justify-center border-4 border-dashed border-comet-border transition-all group-hover:border-comet-accent group-hover:bg-comet-accent/10 group-hover:text-comet-accent">
          <Users
            size={48}
            strokeWidth={1.5}
            className="text-comet-muted group-hover:text-comet-accent transition-colors"
          />
        </div>

        <div className="text-center">
          <h4 className="text-lg font-black text-comet-muted group-hover:text-comet-accent transition-colors tracking-tight">
            Add Hero
          </h4>
        </div>
      </div>
    </div>
  </div>
);
