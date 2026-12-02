'use strict';

module.exports = (sequelize, DataTypes) => {
  const Batch = sequelize.define(
    'Batch',
    {
      id: {
        type: DataTypes.INTEGER.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.INTEGER.UNSIGNED,
        allowNull: false,
      },
      subject: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
    },
    {
      tableName: 'batches',
    }
  );

  Batch.associate = (models) => {
    Batch.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    Batch.hasMany(models.Recipient, { foreignKey: 'batchId', as: 'recipients' });
  };

  return Batch;
};
